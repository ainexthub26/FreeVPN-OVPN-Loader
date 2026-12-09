// Deterministic artifact/identity/baseline verification; never launches the VPN app.
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const assert=require('node:assert/strict');const cp=require('node:child_process');
const asar=require('@electron/asar');const root=path.resolve(__dirname,'..');
const readJson=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
const hash=b=>crypto.createHash('sha256').update(b).digest('hex').toUpperCase();
function fileHash(file){const h=crypto.createHash('sha256'),fd=fs.openSync(file,'r'),buffer=Buffer.alloc(1024*1024);try{let n;while((n=fs.readSync(fd,buffer,0,buffer.length,null))>0)h.update(buffer.subarray(0,n));return h.digest('hex').toUpperCase();}finally{fs.closeSync(fd);}}
const baseline=path.join(root,'.cache/compat-1.0.2-baseline');const artifacts=readJson(path.join(baseline,'artifacts.json'));
for(const file of artifacts){const target=path.join(root,file.path);assert.equal(fs.statSync(target).size,file.bytes,'baseline size '+file.path);assert.equal(fileHash(target),file.sha256,'baseline SHA256 '+file.path);}
function walk(dir){return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(e=>{const p=path.join(dir,e.name);if(p===path.join('release','1.0.2'))return [];return e.isDirectory()?walk(p):[p];});}
const retained=['release','portable-test','portable-test-0.2.1'].flatMap(walk).sort();
assert.deepEqual(retained,artifacts.map(f=>f.path).sort(),'previous artifact/test installation inventories');
const allowed=new Set(['src\\main\\ovpnProfile.ts','package.json','package-lock.json','SUPPORTED_PROFILES.md']);
for(const source of readJson(path.join(baseline,'sources.json'))){if(!allowed.has(source.path))assert.equal(fileHash(path.join(root,source.path)),source.sha256,'unchanged baseline source '+source.path);}
const pkg=readJson(path.join(root,'package.json')),lock=readJson(path.join(root,'package-lock.json'));
assert.equal(pkg.version,'1.0.2');assert.equal(lock.version,'1.0.2');assert.equal(lock.packages[''].version,'1.0.2');
assert.equal(pkg.name,'freevpn-ovpn-loader');assert.equal(pkg.build.productName,'FreeVPN Ovpn Loader');assert.equal(pkg.build.appId,'com.freevpn.ovpnloader');assert.equal(pkg.build.executableName,'FreeVPN Ovpn Loader');assert.equal(pkg.build.directories.output,'release/1.0.2');
const oldLock=readJson(path.join(baseline,'package-lock.json'));delete oldLock.version;delete oldLock.packages[''].version;delete lock.version;delete lock.packages[''].version;assert.deepEqual(lock,oldLock,'dependency tree unchanged');
const zip=path.join(root,'release/1.0.2/FreeVPN-Ovpn-Loader-1.0.2-win-x64.zip');const seven=path.join(root,'node_modules/7zip-bin/win/x64/7za.exe');
assert.match(cp.execFileSync(seven,['t',zip],{encoding:'utf8',windowsHide:true,maxBuffer:1024*1024}),/Everything is Ok/);
const listing=cp.execFileSync(seven,['l','-slt',zip],{encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024});
const entries=listing.split(/\r?\n/).filter(l=>l.startsWith('Path = ')).map(l=>l.slice(7).split('\\').join('/'));
for(const entry of ['FreeVPN Ovpn Loader.exe','resources/app.asar','icudtl.dat','resources.pak','LICENSE.electron.txt','LICENSES.chromium.html'])assert.ok(entries.includes(entry),'ZIP missing '+entry);
assert.ok(entries.some(e=>e.startsWith('locales/')&&e.endsWith('.pak')));assert.ok(entries.some(e=>e.includes('koffi')&&e.includes('win32_x64')&&e.endsWith('.node')));
const archive=path.join(root,'release/1.0.2/win-unpacked/resources/app.asar');
assert.equal(hash(cp.execFileSync(seven,['e','-so',zip,'resources/app.asar'],{windowsHide:true,maxBuffer:64*1024*1024})),fileHash(archive),'ZIP contains inspected app.asar');
for(const file of ['dist/main/ovpnProfile.js','dist/main/main.js','dist/main/profiles.js','dist/main/country.js','dist/main/openvpn.js','dist/renderer/renderer.js','dist/preload/preload.js','LICENSE','NOTICE.md','SUPPORTED_PROFILES.md'])assert.equal(hash(asar.extractFile(archive,path.normalize(file))),fileHash(path.join(root,file)),'current packaged file '+file);
const packaged=JSON.parse(asar.extractFile(archive,'package.json').toString());assert.equal(packaged.name,'freevpn-ovpn-loader');assert.equal(packaged.version,'1.0.2');
const exe=path.join(root,'release/1.0.2/win-unpacked/FreeVPN Ovpn Loader.exe');const fd=fs.openSync(exe,'r'),head=Buffer.alloc(4096);try{fs.readSync(fd,head,0,head.length,0);}finally{fs.closeSync(fd);}
const pe=head.readUInt32LE(0x3c);assert.equal(head.toString('ascii',pe,pe+4),'PE\0\0');assert.equal(head.readUInt16LE(pe+4),0x8664);
assert.equal(fs.readdirSync(path.join(root,'release/1.0.2')).some(f=>/\.exe$/i.test(f)),false,'no NSIS/installer in release root');
const result={zip,bytes:fs.statSync(zip).size,sha256:fileHash(zip),version:'1.0.2',architecture:'x64',integrity:'PASS',packagedCurrentCode:'PASS',identity:'PASS',preservedArtifactFiles:artifacts.length,baselinePreservation:'PASS',dependencyTree:'UNCHANGED',installer:'NONE'};
fs.writeFileSync(path.join(root,'.cache/compat-1.0.2-verification.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
