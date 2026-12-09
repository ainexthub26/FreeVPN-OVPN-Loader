// One-click OpenVPN install helpers (pure parts; msiexec itself runs only on Windows).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'); const path=require('node:path'); const os=require('node:os');
const m=require('../dist/main/openvpnInstall');

test('finds only a correctly named amd64 OpenVPN MSI, newest name wins',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'msi-'));
  try{
    assert.equal(m.findBundledMsi(dir),undefined);
    for(const n of ['OpenVPN-2.7.10-I001-x86.msi','evil.msi','OpenVPN-2.7.10-I001-amd64.msi.asc','readme.txt']) fs.writeFileSync(path.join(dir,n),'x');
    assert.equal(m.findBundledMsi(dir),undefined);
    fs.writeFileSync(path.join(dir,'OpenVPN-2.7.10-I001-amd64.msi'),'x');
    assert.equal(m.findBundledMsi(dir),path.join(dir,'OpenVPN-2.7.10-I001-amd64.msi'));
    assert.equal(m.findBundledMsi(path.join(dir,'missing')),undefined);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('bundled MSI folder differs between packaged app and dev tree',()=>{
  assert.equal(m.bundledMsiDir('R',true),path.join('R','openvpn-msi'));
  assert.equal(m.bundledMsiDir('R',false),path.join('R','vendor','openvpn-msi'));
});

test('version is read from the official file name',()=>{
  assert.equal(m.msiVersion('C:\\x\\OpenVPN-2.7.10-I001-amd64.msi'.replace(/\\/g,path.sep)),'2.7.10');
  assert.equal(m.msiVersion('other.msi'),undefined);
});

test('silent install of engine + win-dco + tap-windows6 only, with a log',()=>{
  const a=m.msiArgs('O.msi','L.log');
  assert.deepEqual(a.slice(0,4),['/i','O.msi','/qn','/norestart']);
  assert.ok(a.includes('ADDLOCAL=OpenVPN,Drivers,Drivers.OvpnDco,Drivers.TAPWindows6'));
  assert.deepEqual(a.slice(-2),['/l*v','L.log']);
  assert.ok(!a.join(' ').includes('GUI'),'no OpenVPN GUI');
});

test('msiexec exit codes map to clear results',()=>{
  assert.deepEqual(m.interpretMsiExit(0),{ok:true,message:'OpenVPN was installed.'});
  assert.equal(m.interpretMsiExit(3010).ok,true); assert.equal(m.interpretMsiExit(3010).rebootRequired,true);
  for(const c of [1602,1603,1618,1625,null,42]) assert.equal(m.interpretMsiExit(c).ok,false);
  assert.match(m.interpretMsiExit(1618).message,/Another installation/);
});

test('signature check requires the OpenVPN Inc publisher',()=>{
  assert.equal(m.EXPECTED_SIGNER,'OpenVPN Inc');
});
test('PowerShell 5.1 children never inherit a PowerShell 7 module path',()=>{
 const {windowsPowerShellEnv}=require('../dist/main/privateFiles');
 const saved=process.env.PSModulePath;process.env.PSModulePath='C:\\pwsh7\\Modules';
 try{const env=windowsPowerShellEnv({FREEVPN_MSI:'x.msi'});
  assert.equal(Object.keys(env).some(k=>k.toLowerCase()==='psmodulepath'),false);assert.equal(env.FREEVPN_MSI,'x.msi');
 }finally{if(saved===undefined)delete process.env.PSModulePath;else process.env.PSModulePath=saved;}
});
