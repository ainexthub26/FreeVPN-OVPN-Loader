const {test}=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs');const path=require('node:path');const {EventEmitter}=require('node:events');const {PassThrough}=require('node:stream');const Module=require('node:module');const cp=require('node:child_process');
const calls=[];const realSpawn=cp.spawn;
cp.spawn=(exe,args,opts)=>{const p=new EventEmitter();p.stdout=new PassThrough();p.stderr=new PassThrough();p.pid=undefined;p.kill=()=>{p.emit('close',0);return true;};calls.push({exe,args,opts,p});return p;};
const original=Module._load;Module._load=function(n,p,...a){if(n==='./jobguard')return {guardChildProcess:()=>true};return original.call(this,n,p,...a);};
const {OpenVpnManager}=require('../dist/main/openvpn');Module._load=original;
test('stale session cleanup only removes owned session directories',()=>{
 fs.mkdirSync(path.join(__dirname,'../.cache/tests'),{recursive:true});const root=fs.mkdtempSync(path.join(__dirname,'../.cache/tests/stale-'));
 try{
  fs.mkdirSync(path.join(root,'session-old'));fs.writeFileSync(path.join(root,'session-old/auth.txt'),'synthetic-test-only');
  fs.writeFileSync(path.join(root,'unrelated.txt'),'keep');
  require('../dist/main/privateFiles').cleanupStaleSessions(root);
  assert.equal(fs.existsSync(path.join(root,'session-old')),false);assert.equal(fs.readFileSync(path.join(root,'unrelated.txt'),'utf8'),'keep');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
const cfg=fs.readFileSync(path.join(__dirname,'fixtures/udp.ovpn'),'utf8')+'\nauth-user-pass\n';
const server={id:'manual',hostName:'vpn.example.com',countryLong:'Unknown',countryShort:'',configBase64:Buffer.from(cfg).toString('base64')};
test('existing manager protects temporary config/auth, never logs secrets, cleans on close, prevents overlapping spawns',async()=>{
 fs.mkdirSync(path.join(__dirname,'../.cache/tests'),{recursive:true});const dir=fs.mkdtempSync(path.join(__dirname,'../.cache/tests/engine-'));const manager=new OpenVpnManager();const logs=[];manager.on('log',l=>logs.push(l));
 try{
  await manager.connect(server,'fixture-openvpn.exe',{profileId:'saved-id',tempRoot:dir,credentials:{username:'alice-secret',password:'password-secret'}});
  assert.equal(calls.length,1);const c=calls[0];
  assert.equal(c.args.includes('password-secret'),false);assert.equal(c.args.includes('alice-secret'),false);
  const auth=c.args[c.args.indexOf('--auth-user-pass')+1];assert.equal(fs.readFileSync(auth,'utf8'),'alice-secret\npassword-secret\n');
  assert.equal(manager.getStatus().profileId,'saved-id');
  c.p.stdout.write('echo password-secret alice-secret\n');
  c.p.stdout.write('Initialization Sequence ');c.p.stderr.write('options warning\n');c.p.stdout.write('Completed\n');
  assert.equal(manager.getStatus().phase,'connected');assert.equal(logs.join('').includes('password-secret'),false);assert.equal(logs.join('').includes('alice-secret'),false);
  const folder=path.dirname(auth);await manager.disconnect();assert.equal(fs.existsSync(folder),false);
  await assert.rejects(()=>manager.connect(server,'fixture',{profileId:'saved',tempRoot:dir,credentials:{username:'bad\nuser',password:'secret'}}));
  assert.equal(calls.length,1);
  await manager.connect(server,'fixture',{profileId:'saved',tempRoot:dir});
  const switching=manager.connect(server,'fixture',{profileId:'saved',tempRoot:dir});
  await assert.rejects(()=>manager.connect(server,'fixture',{profileId:'saved',tempRoot:dir}),/already in progress/);
  await switching;
  assert.equal(calls.length,3,'only the accepted switch spawns another process');
  const failed=calls[2];const tempConfig=failed.args[failed.args.indexOf('--config')+1];
  failed.p.emit('error',new Error('Synthetic fixture spawn error'));
  assert.equal(fs.existsSync(path.dirname(tempConfig)),false,'spawn failure removes temporary config');
 }finally{await manager.disconnect();cp.spawn=realSpawn;fs.rmSync(dir,{recursive:true,force:true});}
});
