// Real renderer/preload + main-process parser/storage/DPAPI; fixture picker, no VPN/network.
const {app,BrowserWindow,ipcMain,safeStorage}=require('electron');
const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const root=path.join(__dirname,'../.cache/gui-compat-1.0.2');fs.mkdirSync(root,{recursive:true});
app.setPath('userData',path.join(root,'electron-data'));app.disableHardwareAcceleration();
const {ProfileStore}=require('../dist/main/profiles');const {parseProfile}=require('../dist/main/ovpnProfile');
let win,store;let connects=0;
const clean=fs.readFileSync(path.join(__dirname,'fixtures/udp.ovpn'),'utf8').replace('vpn.example.com 1194','175.200.114.190 443').replace('proto udp','proto tcp-client');
const original=Buffer.from(clean.replace('client\n','client\nsetenv FRIENDLY_NAME Hunt-VPN-south-korea-175.200.114.190\n').replaceAll('\n','\r\n'));
const source=path.join(root,'south-korea.ovpn');fs.writeFileSync(source,original);
const on=(name,fn)=>ipcMain.handle(name,(_e,...a)=>fn(...a));
on('env:info',()=>({isAdmin:true,openvpn:{found:true,path:'fixture-not-executed'},proxifyre:{found:true}}));
on('vpn:list',()=>[]);on('vpn:status',()=>({phase:'disconnected'}));on('apps:getSelected',()=>[]);
on('profiles:list',()=>store.list());
on('profiles:import',()=>store.import(fs.readFileSync(source),'South Korea fixture'));
on('profiles:connect',()=>{connects++;throw Error('VPN connection is forbidden in offline smoke');});
on('vpn:connect',()=>{connects++;throw Error('VPN connection is forbidden in offline smoke');});
const js=code=>win.webContents.executeJavaScript(code);
const wait=condition=>js(`new Promise((resolve,reject)=>{const end=Date.now()+5000;const timer=setInterval(()=>{if(${condition}){clearInterval(timer);resolve();}else if(Date.now()>end){clearInterval(timer);reject(new Error(${JSON.stringify('GUI condition failed: '+condition)}));}},25);})`);
app.whenReady().then(async()=>{
 try{
  assert.equal(safeStorage.isEncryptionAvailable(),true);
  const dir=path.join(root,'profiles');fs.rmSync(dir,{recursive:true,force:true});store=new ProfileStore(dir,safeStorage);
  win=new BrowserWindow({show:false,width:1220,height:820,webPreferences:{preload:path.resolve(__dirname,'../dist/preload/preload.js'),contextIsolation:true,nodeIntegration:false}});
  await win.loadFile(path.resolve(__dirname,'../dist/renderer/index.html'));
  await wait("!document.querySelector('#importOvpnBtn').disabled");
  await js("document.querySelector('#importOvpnBtn').click()");
  await wait("document.querySelector('#profileBody').textContent.includes('175.200.114.190')");
  const first=store.list()[0];assert.equal(first.port,443);assert.equal(first.proto,'tcp');
  assert.equal(await js("document.querySelector('#mySection').classList.contains('hidden')"),false);
  assert.equal(await js("document.querySelector('#statusPhase').textContent"),'Disconnected');
  assert.equal(await js("document.querySelector('#profileDialog').open"),false,'no compatibility dialog');
  assert.equal(store.resolve(first.id).config,parseProfile(Buffer.from(clean)).config);
  assert.equal(store.resolve(first.id).config.includes('setenv'),false);
  assert.equal(new ProfileStore(dir,safeStorage).list()[0].id,first.id);
  await wait("!document.querySelector('#importOvpnBtn').disabled");await js("document.querySelector('#importOvpnBtn').click()");
  await wait("!document.querySelector('#importOvpnBtn').disabled");assert.equal(store.list().length,1);
  assert.equal(connects,0);assert.ok(fs.readFileSync(source).equals(original),'source file unchanged');
  assert.equal(fs.readFileSync(path.join(dir,'profiles.json'),'utf8').includes('175.200.114.190'),false);
  console.log('PASS: GUI Import .ovpn automatically accepts original-style South Korea FRIENDLY_NAME through real parser + DPAPI store; My Servers, reload, deduplication and source preservation pass. No compatibility controls, VPN or network.');
  app.exit(0);
 }catch(error){console.error(error.stack);app.exit(1);}
});
