const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..', '.cache', 'tests');
fs.mkdirSync(root, { recursive: true });
const pem = fs.readFileSync(path.join(__dirname, 'fixtures', 'udp.ovpn'));
const load = name => { try { return require('../dist/main/' + name); } catch(e) { if(e.code !== 'MODULE_NOT_FOUND') throw e; return {}; } };
const parser = load('ovpnProfile');
const storage = load('profiles');
const parse = text => parser.parseProfile(Buffer.isBuffer(text) ? text : Buffer.from(text));
test('self-contained UDP and TCP profiles expose only derived metadata', () => {
  const p = parse(pem);
  assert.equal(p.host, 'vpn.example.com'); assert.equal(p.port, 1194); assert.equal(p.proto, 'udp');
  assert.equal(p.requiresAuth, false);
  const tcp = parse(pem.toString().replace('proto udp','proto tcp-client').replace('1194','443'));
  assert.equal(tcp.proto, 'tcp'); assert.equal(tcp.port, 443);
});
test('inline private key, certificate and static TLS key blocks are parsed, not directives', () => {
  const key = crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }).privateKey.export({type:'pkcs8',format:'pem'});
  const p = parse(pem + '\n<key>\n' + key + '</key>\n<cert>\n' + parserCertificate() + '\n</cert>');
  assert.equal(p.sensitive, true);
  assert.equal(parse(pem+'\n<tls-auth>\n-----BEGIN OpenVPN Static key V1-----\n'+'a'.repeat(512)+'\n-----END OpenVPN Static key V1-----\n</tls-auth>\nkey-direction 1').sensitive,true);
  assert.throws(()=>parse(pem+'\n<key>\ninvalid\n</key>'));
});
function parserCertificate() { return pem.toString().match(/<ca>\n([\s\S]+?)\n<\/ca>/)[1]; }
test('reject unsafe, unsupported, external and ambiguous input', () => {
  assert.equal(parse(pem).host,'vpn.example.com');
  for (const line of ['up evil.exe','down evil','plugin evil.dll','config other.ovpn','management 127.0.0.1 9999',
    'log C:\\victim','status out.txt','writepid out.pid','ca other.pem','key other.key','auth-user-pass passwords.txt',
    'script-security 2','http-proxy localhost 8080','setenv opt config bad','remote vpn2.example.com 443',
    'remote-cert-tls client', 'tls-export-cert here', 'askpass','<auth-user-pass>\nuser\npass\n</auth-user-pass>']) {
    assert.throws(() => parse(pem + '\n' + line), undefined, line);
  }
  for (const text of ['', 'client\nremote -bad 0', pem.toString().replace('1194','65536'),
    pem.toString().replace('vpn.example.com','bad_host'), pem.toString().replace('</ca>',''),
    pem.toString().replace('proto udp','proto udp\nproto tcp'), pem.toString().replace('client','client\u0000')]) {
    assert.throws(() => parse(text));
  }
  assert.throws(() => parse(Buffer.from([0xff,0xfe,0,0])));
  assert.throws(() => parse(Buffer.alloc(1024 * 1024 + 1, 32)));
  assert.throws(() => parse(pem.toString().replace('MI','!!')));
});
test('auth requirement is metadata and filenames are never accepted as auth sources', () => {
  assert.equal(parse(pem + '\nauth-user-pass').requiresAuth, true);
});
// Real filesystem with a disposable encryption adapter; Electron/DPAPI is checked separately.
test('encrypted persistence, reload, duplicate prevention, rename and isolated delete', () => {
  const dir = fs.mkdtempSync(path.join(root,'store-'));
  const key = crypto.randomBytes(32);
  const secure = { isEncryptionAvailable: () => true,
    encryptString: s => { const iv=crypto.randomBytes(12); const c=crypto.createCipheriv('aes-256-gcm',key,iv); const b=Buffer.concat([c.update(s,'utf8'),c.final()]); return Buffer.concat([iv,c.getAuthTag(),b]); },
    decryptString: b => {const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12)); d.setAuthTag(b.subarray(12,28)); return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString();} };
  try {
    const store = new storage.ProfileStore(dir,secure);
    const first = store.import(pem,'Office');
    assert.equal(store.import(pem,'Duplicate').id,first.id);
    assert.equal(store.list().length,1);
    assert.equal(JSON.stringify(store.list()).includes('CERTIFICATE'),false);
    assert.equal(fs.readFileSync(path.join(dir,'profiles.json'),'utf8').includes('vpn.example.com'),false);
    const again = new storage.ProfileStore(dir,secure);
    assert.equal(again.list()[0].id,first.id);
    again.rename(first.id,'Renamed');
    assert.equal(again.list()[0].name,'Renamed'); assert.equal(again.resolve(first.id).config,parse(pem).config);
    const second = again.import(Buffer.from(pem.toString().replace('vpn.example.com','second.example.com')),'Second');
    again.delete(first.id); assert.deepEqual(again.list().map(p=>p.id),[second.id]);
    assert.throws(()=>again.resolve(first.id));
    assert.throws(()=>again.rename(second.id,'\n'));
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
test('secure storage unavailable fails closed without writing a profile', () => {
  const dir=fs.mkdtempSync(path.join(root,'locked-'));
  try { const s=new storage.ProfileStore(dir,{isEncryptionAvailable:()=>false}); assert.throws(()=>s.import(pem,'Test'),/secure|encrypt/i); assert.equal(fs.existsSync(path.join(dir,'profiles.json')),false); }
  finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
