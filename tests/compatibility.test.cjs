const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');
const {parseProfile}=require('../dist/main/ovpnProfile');
const {ProfileStore}=require('../dist/main/profiles');
const clean=fs.readFileSync(path.join(__dirname,'fixtures/udp.ovpn'),'utf8')
 .replace('vpn.example.com 1194','175.200.114.190 443').replace('proto udp','proto tcp-client');
const metadata='setenv FRIENDLY_NAME Hunt-VPN-south-korea-175.200.114.190';
const withMetadata=(line=metadata,base=clean)=>base.replace('client\n','client\n'+line+'\n');
const parse=s=>parseProfile(Buffer.from(s));
const temp=()=>{const root=path.join(__dirname,'../.cache/tests');fs.mkdirSync(root,{recursive:true});return fs.mkdtempSync(path.join(root,'compat-'));};
function secureStorage() {
 const key=crypto.randomBytes(32);
 return {isEncryptionAvailable:()=>true,
  encryptString:s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);const data=Buffer.concat([c.update(s,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),data]);},
  decryptString:b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString();}};
}
test('original-style South Korean FRIENDLY_NAME imports with identical effective configuration',()=>{
 const original=parse(withMetadata());const corrected=parse(clean);
 assert.deepEqual(original,corrected);
 assert.equal(original.host,'175.200.114.190');assert.equal(original.port,443);assert.equal(original.proto,'tcp');
 assert.equal(original.config.includes('setenv'),false);
});
test('FRIENDLY_NAME allows one bounded quoted or plain value and retains normal comment syntax',()=>{
 for(const line of ['setenv FRIENDLY_NAME "South Korea VPN"','setenv FRIENDLY_NAME \'South Korea VPN\'',
  'setenv FRIENDLY_NAME '+ 'x'.repeat(256),'setenv FRIENDLY_NAME Name # metadata comment']) {
   assert.equal(parse(withMetadata(line)).config,parse(clean).config);
 }
 assert.deepEqual(parse(withMetadata().replaceAll('\n','\r\n')),parse(clean));
});
test('malformed FRIENDLY_NAME and all other setenv/unknown/bypass directives stay rejected',()=>{
 const lines=['setenv','setenv FRIENDLY_NAME','setenv FRIENDLY_NAME ""','setenv FRIENDLY_NAME "   "',
  'setenv FRIENDLY_NAME one two','setenv FRIENDLY_NAME '+ 'x'.repeat(257),
  'setenv FRIENDLY_NAME "unterminated','setenv FRIENDLY_NAME "multi\nline"','setenv FRIENDLY_NAME bad\\value',
  'setenv FRIENDLY_NAME value\nsetenv FRIENDLY_NAME other','setenv FRIENDLY_NAME value\nsetenv opt anything',
  'setenv opt config other.ovpn','setenv FORWARD_COMPATIBLE 1','setenv PATH temp','setenv friendly_name value',
  'ignore-unknown-option setenv','unknown-provider-option yes','up command.exe','down command.exe',
  'script-security 2','plugin plugin.dll','config nested.ovpn','management localhost 9999',
  'log output.log','status output.txt','writepid output.pid','ca external.crt','key external.key'];
 for(const line of lines)assert.throws(()=>parse(withMetadata(line)),undefined,line);
 assert.throws(()=>parse(withMetadata('unknown-provider-option yes')),/Unsupported directive 'unknown-provider-option' at line 2/);
});
test('metadata remains opaque and cannot change runtime directives, TLS material or auth behavior',()=>{
 // Synthetic, disposable key generated in memory; no user private material.
 const key=crypto.generateKeyPairSync('rsa',{modulusLength:1024}).privateKey.export({type:'pkcs8',format:'pem'});
 const cert=clean.match(/<ca>\n([\s\S]+?)\n<\/ca>/)[1];
 const base=clean+'\nauth-user-pass\ncipher AES-256-CBC\nauth SHA256\nredirect-gateway def1\n'+
  '<cert>\n'+cert+'\n</cert>\n<key>\n'+key+'</key>\n<tls-auth>\n-----BEGIN OpenVPN Static key V1-----\n'+'a'.repeat(512)+'\n-----END OpenVPN Static key V1-----\n</tls-auth>\nkey-direction 1\n';
 const result=parse(withMetadata('setenv FRIENDLY_NAME "$(Never-Execute command)"',base));
 assert.deepEqual(result,parse(base));assert.equal(result.requiresAuth,true);assert.equal(result.sensitive,true);
 for(const kind of ['ca','cert','key','tls-auth']) {
  const block=base.match(new RegExp('<'+kind+'>[\\s\\S]+?</'+kind+'>'))[0];
  assert.equal(result.config.includes(block),true,'exact inline '+kind+' block retained');
 }
 for(const line of ['remote 175.200.114.190 443','proto tcp-client','auth-user-pass','cipher AES-256-CBC','auth SHA256','redirect-gateway def1'])assert.ok(result.config.split('\n').includes(line));
});
test('source files remain unchanged and metadata/clean imports deduplicate without renaming',()=>{
 const dir=temp();const store=new ProfileStore(dir,secureStorage());
 try {
  const file=path.join(dir,'source.ovpn');const input=Buffer.from(withMetadata().replaceAll('\n','\r\n'));
  fs.writeFileSync(file,input);const original=store.import(fs.readFileSync(file),'Original filename');
  assert.ok(fs.readFileSync(file).equals(input));
  assert.equal(store.import(Buffer.from(clean),'Different display name').id,original.id);
  assert.equal(store.list().length,1);assert.equal(store.list()[0].name,'Original filename');
  assert.equal(store.resolve(original.id).config,parse(clean).config);
  assert.equal(JSON.stringify(store.list()).includes('CERTIFICATE'),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('legacy 0.2.1 encrypted envelope is readable and stays compatible after new metadata import',()=>{
 const dir=temp();const secure=secureStorage();
 try {
  const id='6f8a0d01-2ed4-4e04-88d9-ab38f9359bbb';
  const configuration=parse(clean).config;
  const legacy=[{id,name:'Legacy name',config:configuration,hash:crypto.createHash('sha256').update(configuration).digest('hex'),
   country:{countryLong:'South Korea',countryShort:'KR',source:'exit-ip',exitIp:'175.200.114.190',detectedAt:Date.now()}}];
  fs.writeFileSync(path.join(dir,'profiles.json'),JSON.stringify({version:1,encrypted:secure.encryptString(JSON.stringify(legacy)).toString('base64')}));
  const store=new ProfileStore(dir,secure);assert.equal(store.resolve(id).country.countryShort,'KR');
  assert.equal(store.import(Buffer.from(withMetadata()),'Metadata name').id,id);
  assert.equal(store.list()[0].name,'Legacy name');
  store.rename(id,'Retained');const reloaded=new ProfileStore(dir,secure);
  assert.equal(reloaded.resolve(id).config,configuration);assert.equal(reloaded.resolve(id).country.countryShort,'KR');
  assert.equal(fs.readFileSync(path.join(dir,'profiles.json'),'utf8').includes('PRIVATE KEY'),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
