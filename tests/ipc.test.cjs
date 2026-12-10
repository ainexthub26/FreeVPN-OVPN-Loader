const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const fs=require('node:fs'); const path=require('node:path'); const {EventEmitter}=require('node:events');
fs.mkdirSync(path.join(__dirname,'../.cache/tests'),{recursive:true});const dir=fs.mkdtempSync(path.join(__dirname,'../.cache/tests/ipc-'));
const config=fs.readFileSync(path.join(__dirname,'fixtures/udp.ovpn'),'utf8');
const handlers=new Map(); const calls=[]; let picker={canceled:true,filePaths:[]}; let deletion=1;
const paths={appData:dir}; let instance;
class Manager extends EventEmitter { constructor(){super();instance=this;} getStatus(){return {phase:'disconnected'};} async connect(...a){calls.push(a);} async disconnect(){} }
class Window { constructor(){this.webContents={send(){},mainFrame:{},setWindowOpenHandler(){},on(){}};global.testWin=this;} removeMenu(){} setIcon(){} loadFile(){} on(){} static getAllWindows(){return [];} }
class Tray {setToolTip(){} setContextMenu(){} on(){} setImage(){}}
const app={isPackaged:false,setName(n){this.name=n;},setAppUserModelId(){},getVersion:()=>"1.0.3",getPath:k=>paths[k],setPath:(k,v)=>paths[k]=v,commandLine:{appendSwitch(){}},requestSingleInstanceLock:()=>true,on(){},whenReady:()=>Promise.resolve(),quit(){}};
const electron={app,BrowserWindow:Window,Tray,Menu:{buildFromTemplate:x=>x},nativeImage:{createFromBuffer:()=>({})},ipcMain:{handle:(n,f)=>handlers.set(n,f)},shell:{},dialog:{showOpenDialog:async()=>picker,showMessageBox:async()=>({response:deletion})},safeStorage:{isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()}};
const gate={id:'gate-1',hostName:'gate',ip:'192.0.2.1',countryLong:'Test',countryShort:'',ping:1,speedMbps:1,sessions:1,uptimeHours:1,score:1,proto:'udp',configBase64:Buffer.from(config).toString('base64')};
const orig=Module._load;
Module._load=function(name,parent,...rest){if(name==='electron')return electron; if(parent?.filename.endsWith(path.join('main','main.js'))){
  if(name==='./openvpn')return {OpenVpnManager:Manager,locateOpenVpn:()=>({found:true,path:'unused-test-openvpn'}),isAdmin:async()=>true};
  if(name==='./vpngate')return {fetchServers:async()=>[gate]};
  if(name==='./splitProxy')return {SplitProxy:class{}};
  if(name==='./proxifyre')return {ProxifyreManager:class{},locateProxifyre:()=>({found:false})};
  if(name==='./linuxSplit')return {LinuxSplitTunnel:class{}};
}return orig.call(this,name,parent,...rest);};
require('../dist/main/main');
const ready=new Promise(resolve=>setImmediate(resolve));
const event=()=>({sender:global.testWin.webContents,senderFrame:global.testWin.webContents.mainFrame});
const invoke=async(name,...args)=>{await ready; const h=handlers.get(name);assert.equal(typeof h,'function','handler '+name);return h(event(),...args);};
test('isolated identity, secure ID connections, deletion and automatic main-process country status',async t=>{
 try {
  await ready;
  assert.equal(paths.userData,path.join(dir,'FreeVPN Ovpn Loader'));
  assert.equal(app.name,'FreeVPN - OVPN Loader');
  assert.equal(await invoke('profiles:import'),null);
  assert.deepEqual(await invoke('profiles:list'),[]);
  const listed=await invoke('vpn:list');
  assert.equal(listed[0].id,'gate-1');assert.equal('configBase64' in listed[0],false);
  await assert.rejects(()=>invoke('vpn:connect',{...gate,configBase64:Buffer.from('up evil').toString('base64')}));
  await assert.rejects(()=>invoke('vpn:connect','unknown'));
  assert.equal(calls.length,0);
  await invoke('vpn:connect','gate-1',{splitTunnel:false});
  assert.equal(calls[0][0].configBase64,gate.configBase64);
  picker={canceled:false,filePaths:[path.join(__dirname,'fixtures/udp.ovpn')]};
  const imported=await invoke('profiles:import');
  assert.equal(imported.host,'vpn.example.com');assert.equal('config' in imported,false);
  assert.equal(calls.length,1,'import must not connect');
  await invoke('profiles:connect',imported.id);
  assert.equal(calls.length,2);assert.equal(calls[1][2].profileId,imported.id);
  await invoke('profiles:rename',imported.id,'Home');
  await invoke('vpn:list');assert.equal((await invoke('profiles:list'))[0].name,'Home');
  assert.equal(await invoke('profiles:delete',imported.id),false);
  deletion=0;assert.equal(await invoke('profiles:delete',imported.id),true);
  assert.deepEqual(await invoke('profiles:list'),[]);
  assert.throws(()=>handlers.get('vpn:connect')({sender:{},senderFrame:{}},'gate-1'),/Untrusted/);
  let requests=0;
  t.mock.method(require('node:https'),'get',(url,options,callback)=>{
    assert.equal(url,'https://ipwho.is/');requests++;
    const req=new EventEmitter();req.destroy=()=>{};
    process.nextTick(()=>{
      const res=require('node:stream').Readable.from([JSON.stringify({success:true,ip:'219.100.37.246',country:'Japan',country_code:'JP'})]);
      res.statusCode=200;res.headers={'content-type':'application/json'};callback(res);
    });return req;
  });
  const jpFile=path.join(dir,'japan.ovpn');
  fs.writeFileSync(jpFile,config.replace('vpn.example.com 1194','219.100.37.224 443').replace('proto udp','proto tcp-client'));
  picker={canceled:false,filePaths:[jpFile]};const jp=await invoke('profiles:import');await invoke('profiles:connect',jp.id);
  const raw={phase:'connecting',profileId:jp.id,since:123,server:{hostName:'219.100.37.224',countryLong:'Unknown',countryShort:''}};
  instance.emit('status',raw);await new Promise(r=>setImmediate(r));assert.equal(requests,0);
  instance.emit('status',{...raw,phase:'connected'});await new Promise(r=>setImmediate(r));
  const displayed=await invoke('vpn:status');assert.equal(displayed.phase,'connected');assert.equal(displayed.server.hostName,'219.100.37.224');
  assert.equal(displayed.server.countryLong,'Japan');assert.equal(displayed.server.countryShort,'JP');assert.equal(requests,1);
  const cached=new (require('../dist/main/profiles').ProfileStore)(paths.userData,electron.safeStorage).resolve(jp.id);
  assert.equal(cached.country.exitIp,'219.100.37.246');assert.equal(cached.country.countryShort,'JP');
  instance.emit('status',{...raw,phase:'connected'});await new Promise(r=>setImmediate(r));assert.equal(requests,1);
  instance.emit('status',{phase:'disconnected'});
  const originalGate={phase:'connected',server:{hostName:'public-vpn-198',countryLong:'Japan',countryShort:'JP'}};
  instance.emit('status',originalGate);assert.deepEqual(await invoke('vpn:status'),originalGate);assert.equal(requests,1);
 } finally {Module._load=orig;fs.rmSync(dir,{recursive:true,force:true});}
});
