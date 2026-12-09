// Read-only release verification, plus one project-local JSON evidence report.
const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const assert=require('node:assert/strict');const cp=require('node:child_process');
const asar=require('@electron/asar');
const root=path.resolve(__dirname,'..');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex').toUpperCase();
const original=JSON.parse(fs.readFileSync(path.join(root,'.cache/country-baseline/hashes.json'),'utf8').replace(/^\uFEFF/,''));
const protectedPaths=['EXECUTION_SPEC.md','RESULT.md','release\\FreeVPN-Ovpn-Loader-win-x64.zip',
 'src\\main\\openvpn.ts','src\\main\\ovpnProfile.ts','src\\main\\vpngate.ts','src\\renderer\\renderer.ts',
 'src\\renderer\\index.html','src\\renderer\\styles.css','src\\preload\\preload.ts','src\\shared\\types.ts'];
for(const name of protectedPaths){const baseline=original.find(r=>r.path===name);assert.ok(baseline,name);assert.equal(hash(fs.readFileSync(path.join(root,name))),baseline.sha256,'protected baseline '+name);}
const zip=path.join(root,'release/0.2.1/FreeVPN-Ovpn-Loader-0.2.1-win-x64.zip');
const seven=path.join(root,'node_modules/7zip-bin/win/x64/7za.exe');
const integrity=cp.execFileSync(seven,['t',zip],{encoding:'utf8',windowsHide:true,maxBuffer:1024*1024});
assert.match(integrity,/Everything is Ok/);
const listing=cp.execFileSync(seven,['l','-slt',zip],{encoding:'utf8',windowsHide:true,maxBuffer:2*1024*1024});
const paths=listing.split(/\r?\n/).filter(s=>s.startsWith('Path = ')).map(s=>s.slice(7).split('\\').join('/'));
for(const name of ['FreeVPN Ovpn Loader.exe','resources/app.asar','icudtl.dat','resources.pak','LICENSE.electron.txt','LICENSES.chromium.html'])assert.ok(paths.includes(name),'ZIP missing '+name);
assert.ok(paths.some(p=>p.startsWith('locales/')&&p.endsWith('.pak')),'locale resources');
assert.ok(paths.some(p=>p.includes('koffi')&&p.includes('win32_x64')&&p.endsWith('.node')),'Windows x64 native dependency');
const archive=path.join(root,'release/0.2.1/win-unpacked/resources/app.asar');
// Verify that the inspected app.asar is byte-identical to the actual ZIP entry.
const inside=cp.execFileSync(seven,['e','-so',zip,'resources/app.asar'],{windowsHide:true,maxBuffer:64*1024*1024});
assert.equal(hash(inside),hash(fs.readFileSync(archive)));
for(const file of ['dist/main/country.js','dist/main/main.js','dist/main/profiles.js','dist/renderer/renderer.js','dist/preload/preload.js','LICENSE','NOTICE.md','SUPPORTED_PROFILES.md']) {
 assert.equal(hash(asar.extractFile(archive,path.normalize(file))),hash(fs.readFileSync(path.join(root,file))),'packaged current file '+file);
}
const pkg=JSON.parse(asar.extractFile(archive,'package.json').toString());
assert.equal(pkg.name,'freevpn-ovpn-loader');assert.equal(pkg.version,'0.2.1');
const exe=fs.readFileSync(path.join(root,'release/0.2.1/win-unpacked/FreeVPN Ovpn Loader.exe'));
const pe=exe.readUInt32LE(0x3c);assert.equal(exe.toString('ascii',pe,pe+4),'PE\0\0');assert.equal(exe.readUInt16LE(pe+4),0x8664);
assert.equal(fs.readdirSync(path.join(root,'release/0.2.1')).some(n=>/\.exe$/i.test(n)),false,'no installer in release root');
const result={zip,bytes:fs.statSync(zip).size,sha256:hash(fs.readFileSync(zip)),zipIntegrity:'PASS',packagedCurrentCode:'PASS',architecture:'x64',version:pkg.version,protectedBaseline:'PASS',noInstaller:'PASS',protectedPaths};
fs.writeFileSync(path.join(root,'.cache/country-release-verification.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
