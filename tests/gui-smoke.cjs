// Offline Electron integration: real renderer/preload and Windows DPAPI, no VPN engine.
const {app,BrowserWindow,ipcMain,safeStorage}=require('electron');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const root=path.join(__dirname,'../.cache/gui-country');fs.mkdirSync(root,{recursive:true});
app.setPath('userData',path.join(root,'electron-data'));app.disableHardwareAcceleration();
let win;let imported=[];let status={phase:'disconnected'};let auth;let gateCalls=0;
const profile={id:'fixture-profile',name:'Offline fixture',host:'219.100.37.224',port:443,proto:'tcp',requiresAuth:true};
const {ManualCountryStatus}=require('../dist/main/country');
const countryStatus=new ManualCountryStatus({
 profiles:{resolve:()=>({...profile,config:'client\ndev tun\nproto tcp-client\nremote 219.100.37.224 443\n'}),saveCountry(){}},
 servers:()=>[],publish:s=>{status=s;win.webContents.send('vpn:status',s);},
 lookup:()=>new Promise(resolve=>setImmediate(()=>resolve({countryLong:'Japan',countryShort:'JP',source:'exit-ip',exitIp:'219.100.37.246',detectedAt:Date.now()})))
});
const gate={id:'gate-fixture',hostName:'gate.example.com',countryLong:'Japan',countryShort:'JP',ip:'192.0.2.1',ping:10,speedMbps:10,sessions:1,uptimeHours:1,score:100,proto:'tcp'};
const register=(n,f)=>ipcMain.handle(n,(_e,...a)=>f(...a));
register('env:info',()=>({isAdmin:true,openvpn:{found:true,path:'fixture-not-executed'},proxifyre:{found:true}}));
register('vpn:list',()=>[gate,{...gate,id:'gate-fixture-2',hostName:'second.gate.example.com'}]);register('vpn:status',()=>status);
register('vpn:connect',()=>{gateCalls++;status={phase:'error',message:'Synthetic fixture failure'};win.webContents.send('vpn:status',status);});
register('apps:getSelected',()=>[]);register('profiles:list',()=>imported);
register('profiles:import',()=>{imported=[profile];return profile;});
register('profiles:rename',(id,name)=>{assert.equal(id,profile.id);profile.name=name;});
register('profiles:delete',id=>{assert.equal(id,profile.id);imported=[];return true;});
register('profiles:connect',(id,credentials)=>{assert.equal(id,profile.id);auth=credentials;status=countryStatus.handle({phase:'connected',profileId:id,server:{hostName:profile.host,countryLong:'Unknown',countryShort:''}},false);win.webContents.send('vpn:status',status);});
register('vpn:disconnect',()=>{countryStatus.cancel();status={phase:'disconnected'};win.webContents.send('vpn:status',status);});
const js=code=>win.webContents.executeJavaScript(code);
const wait=expression=>js(`new Promise((resolve,reject)=>{const deadline=Date.now()+5000;const timer=setInterval(()=>{if(${expression}){clearInterval(timer);resolve(true);}else if(Date.now()>deadline){clearInterval(timer);reject(new Error(${JSON.stringify('GUI condition timed out: '+expression)}));}},25);})`);
app.whenReady().then(async()=>{
 try{
  assert.equal(safeStorage.isEncryptionAvailable(),true,'Windows DPAPI available');
  const {ProfileStore}=require('../dist/main/profiles');
  const storageDir=path.join(root,'dpapi');fs.rmSync(storageDir,{recursive:true,force:true});
  const store=new ProfileStore(storageDir,safeStorage);
  const fixture=fs.readFileSync(path.join(__dirname,'fixtures/udp.ovpn'));
  const saved=store.import(fixture,'DPAPI fixture');
  assert.equal(new ProfileStore(storageDir,safeStorage).list()[0].id,saved.id);
  const disk=fs.readFileSync(path.join(storageDir,'profiles.json'),'utf8');
  assert.equal(disk.includes('CERTIFICATE'),false);assert.equal(disk.includes('vpn.example.com'),false);
  fs.rmSync(storageDir,{recursive:true,force:true});
  win=new BrowserWindow({show:false,width:1220,height:820,webPreferences:{preload:path.resolve(__dirname,'../dist/preload/preload.js'),contextIsolation:true,nodeIntegration:false}});
  const errors=[];win.webContents.on('console-message',(_e,level,message)=>{if(level>=3)errors.push(message);});
  await win.loadFile(path.resolve(__dirname,'../dist/renderer/index.html'));
  await wait("document.querySelector('#serverBody').textContent.includes('gate.example.com')");
  assert.equal(await js('document.title'),'FreeVPN Ovpn Loader');
  await js("document.querySelector('#importOvpnBtn').click()");
  await wait("document.querySelector('#profileBody').textContent.includes('Offline fixture')");
  assert.equal(await js("document.querySelector('#mySection').classList.contains('hidden')"),false);
  assert.equal(status.phase,'disconnected','import does not connect');
  await js("document.querySelector('#profileBody button[data-action=rename]').click()");
  await wait("document.querySelector('#profileDialog').open");
  await js("document.querySelector('#profileFirst').value='Renamed offline';document.querySelector('#profileForm').requestSubmit()");
  await wait("document.querySelector('#profileBody').textContent.includes('Renamed offline')");
  await js("document.querySelector('#refreshBtn').click()");
  await wait("!document.querySelector('#refreshBtn').disabled");
  assert.equal(await js("document.querySelector('#profileBody').textContent.includes('Renamed offline')"),true);
  await js("document.querySelector('#fastestBtn').click()");
  await wait("document.querySelector('#statusPhase').textContent==='Error'");
  await js("document.querySelector('#profileBody button[data-action=connect]').click()");
  await wait("document.querySelector('#profileDialog').open");
  await js("document.querySelector('#profileFirst').value='synthetic-user';document.querySelector('#profilePassword').value='synthetic-password';document.querySelector('#profileForm').requestSubmit()");
  await wait("document.querySelector('#statusPhase').textContent==='Connected'");
  await wait("document.querySelector('#statusDetail').textContent==='🇯🇵 Japan · 219.100.37.224'");
  assert.equal(await js("document.querySelector('#statusDot').classList.contains('connected')"),true);
  await js('new Promise(resolve=>setTimeout(resolve,600))');
  assert.equal(gateCalls,1,'cancelled Fastest timer must not replace the manual connection');
  assert.deepEqual(auth,{username:'synthetic-user',password:'synthetic-password'});auth=undefined;
  assert.equal(await js("document.querySelector('#profilePassword').value"),'');
  await js("document.querySelector('#disconnectBtn').click()");
  await wait("document.querySelector('#statusPhase').textContent==='Disconnected'");
  fs.writeFileSync(path.join(root,'my-servers.png'),(await win.webContents.capturePage()).toPNG());
  await js("document.querySelector('#profileBody button[data-action=delete]').click()");
  await wait("document.querySelector('#profileBody').textContent.includes('get started')");
  await js("document.querySelector('#gateTab').click();document.querySelector('#search').value='no-match';document.querySelector('#search').dispatchEvent(new Event('input'))");
  assert.equal(await js("document.querySelector('#serverBody').textContent.includes('No servers match')"),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: original renderer displays 🇯🇵 Japan · 219.100.37.224; import, rename, refresh preservation, auth clearing, disconnect/delete/filter and Windows DPAPI. No VPN engine or network invoked.');
  app.exit(0);
 }catch(e){
  console.error(e.stack);
  if(win)console.error('Diagnostic status:',JSON.stringify({sent:status,dom:await js("({phase:document.querySelector('#statusPhase').textContent,detail:document.querySelector('#statusDetail').textContent})")}));
  app.exit(1);
 }
});
