// New-version notice and auto-reconnect decisions (pure parts).
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const up=require('../dist/main/updateCheck');

const PAGE='https://github.com/ainexthub26/FreeVPN-OVPN-Loader/releases/tag/v1.0.5';
const okFetch=(body,status=200)=>async()=>({ok:status>=200&&status<300,status,text:async()=>typeof body==='string'?body:JSON.stringify(body)});

test('versions compare numerically, junk never counts as newer',()=>{
 assert.equal(up.isNewer('v1.0.10','1.0.9'),true);
 assert.equal(up.isNewer('1.1.0','1.0.99'),true);
 assert.equal(up.isNewer('v1.0.4','1.0.4'),false);
 assert.equal(up.isNewer('v1.0.3','1.0.4'),false);
 for(const bad of ['v1.0.5-beta','latest','',null,'1.0','1.0.5.1']) assert.equal(up.isNewer(bad,'1.0.4'),false,String(bad));
});

test('latest release answer: newer, same, prerelease, foreign link, odd shape',()=>{
 assert.deepEqual(up.interpretLatestRelease({tag_name:'v1.0.5',html_url:PAGE},'1.0.4'),{current:'1.0.4',latest:'1.0.5',url:PAGE,newer:true});
 assert.equal(up.interpretLatestRelease({tag_name:'v1.0.4',html_url:PAGE},'1.0.4').newer,false);
 assert.equal(up.interpretLatestRelease({tag_name:'v9.0.0',html_url:PAGE,prerelease:true},'1.0.4').newer,false);
 assert.equal(up.interpretLatestRelease({tag_name:'v9.0.0',html_url:'https://evil.example/releases/'},'1.0.4').newer,false);
 assert.equal(up.interpretLatestRelease('nope','1.0.4').newer,false);
});

test('update check never throws: HTTP error, bad JSON, network failure, timeout',async()=>{
 assert.equal((await up.checkForUpdate('1.0.4',okFetch({tag_name:'v1.0.5',html_url:PAGE}))).newer,true);
 assert.equal((await up.checkForUpdate('1.0.4',okFetch({message:'rate limited'},403))).newer,false);
 assert.equal((await up.checkForUpdate('1.0.4',okFetch('{not json'))).newer,false);
 assert.equal((await up.checkForUpdate('1.0.4',async()=>{throw new Error('offline');})).newer,false);
 const hang=(_u,o)=>new Promise((_r,rej)=>o.signal.addEventListener('abort',()=>rej(new Error('aborted'))));
 assert.equal((await up.checkForUpdate('1.0.4',hang,50)).newer,false);
});

test('only this repository\'s release pages may be opened from the notice',()=>{
 assert.equal(up.isReleasePageUrl(PAGE),true);
 for(const bad of ['https://github.com/other/repo/releases/','javascript:alert(1)',PAGE+'" onmouseover="x',42]) assert.equal(up.isReleasePageUrl(bad),false,String(bad));
});

test('auto-reconnect: only a real drop counts; same server first, then same country, then elsewhere',async()=>{
 const rc=await import(pathToFileURL(path.join(__dirname,'../dist/renderer/reconnect.js')).href);
 assert.equal(rc.isUnexpectedDrop('connected',{phase:'disconnected',message:'Connection closed'}),true);
 assert.equal(rc.isUnexpectedDrop('disconnecting',{phase:'disconnected'}),false,'user disconnect');
 assert.equal(rc.isUnexpectedDrop('connected',{phase:'disconnected'}),false,'no drop message');
 assert.equal(rc.isUnexpectedDrop('connecting',{phase:'error',message:'x'}),false,'failed attempt is not a drop');
 const s=(id,c)=>({id,countryShort:c});
 const ranked=[s('us1','US'),s('jp2','JP'),s('kr1','KR'),s('jp1','JP'),s('jp3','JP')];
 assert.deepEqual(rc.reconnectPlan(s('jp1','JP'),ranked).map(x=>x.id),['jp1','jp2','jp3']);
 assert.deepEqual(rc.reconnectPlan(s('de1','DE'),ranked).map(x=>x.id),['de1','us1','jp2'],'lost server no longer listed');
 assert.deepEqual(rc.reconnectPlan(s('jp1','JP'),[],3).map(x=>x.id),['jp1']);
});

test('auto-reconnect success line names the server and the time it took',async()=>{
 const rc=await import(pathToFileURL(path.join(__dirname,'../dist/renderer/reconnect.js')).href);
 assert.equal(rc.reconnectedMessage({countryLong:'Japan',hostName:'vpn891849150'},8200),'✓ Reconnected to Japan · vpn891849150 after 8 s.');
 assert.equal(rc.reconnectedMessage({hostName:'vpn.example.com'},300),'✓ Reconnected to vpn.example.com after 1 s.');
 assert.equal(rc.reconnectedMessage(undefined,5000),'✓ Reconnected after 5 s.');
});

test('connect on start: stored server is read safely',async()=>{
 const rc=await import(pathToFileURL(path.join(__dirname,'../dist/renderer/reconnect.js')).href);
 assert.deepEqual(rc.parseSavedServer(JSON.stringify({id:'a1',hostName:'vpn1',ip:'1.2.3.4',countryLong:'Japan'})),{id:'a1',hostName:'vpn1',ip:'1.2.3.4',countryLong:'Japan'});
 assert.deepEqual(rc.parseSavedServer(JSON.stringify({id:'a1',hostName:'vpn1',ip:'1.2.3.4'})),{id:'a1',hostName:'vpn1',ip:'1.2.3.4',countryLong:''});
 for(const bad of [null,undefined,'','{bad json','[]','42','null',JSON.stringify({id:'a1',hostName:'vpn1'}),JSON.stringify({id:1,hostName:'vpn1',ip:'1.2.3.4'}),JSON.stringify({id:'a1',hostName:'',ip:'1.2.3.4'}),JSON.stringify({id:'x'.repeat(200),hostName:'h',ip:'1'}),'x'.repeat(3000)])
  assert.equal(rc.parseSavedServer(bad),null,String(bad).slice(0,40));
});

test('connect on start: last server first (by id or host+ip), else the fastest',async()=>{
 const rc=await import(pathToFileURL(path.join(__dirname,'../dist/renderer/reconnect.js')).href);
 const s=(id,c,h=id,ip='10.0.0.'+id.length)=>({id,countryShort:c,hostName:h,ip});
 const ranked=[s('us1','US'),s('jp2','JP'),s('kr1','KR'),s('jp1','JP','vpn-jp1','9.9.9.9'),s('jp3','JP'),s('de1','DE'),s('fr1','FR')];
 let r=rc.startPlan({id:'jp1',hostName:'vpn-jp1',ip:'9.9.9.9',countryLong:'Japan'},ranked);
 assert.equal(r.remembered.id,'jp1'); assert.deepEqual(r.plan.map(x=>x.id),['jp1','jp2','jp3']);
 r=rc.startPlan({id:'old-id',hostName:'vpn-jp1',ip:'9.9.9.9',countryLong:'Japan'},ranked);
 assert.equal(r.remembered.id,'jp1','found again after the list was refreshed');
 r=rc.startPlan({id:'gone',hostName:'nope',ip:'1.1.1.1',countryLong:''},ranked);
 assert.equal(r.remembered,null); assert.deepEqual(r.plan.map(x=>x.id),['us1','jp2','kr1','jp1','jp3','de1']);
 r=rc.startPlan(null,ranked); assert.equal(r.remembered,null); assert.equal(r.plan.length,rc.START_TRIES);
 r=rc.startPlan(null,[]); assert.deepEqual(r.plan,[]);
});
