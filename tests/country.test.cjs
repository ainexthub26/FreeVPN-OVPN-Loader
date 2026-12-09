const {test}=require('node:test');
const assert=require('node:assert/strict');
const https=require('node:https');const {EventEmitter}=require('node:events');const {Readable}=require('node:stream');
const fs=require('node:fs');const path=require('node:path');
let country;try{country=require('../dist/main/country');}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;country={};}
const response={success:true,ip:'219.100.37.246',country:'Japan',country_code:'JP'};
const known={countryLong:'Japan',countryShort:'JP',source:'exit-ip',exitIp:'219.100.37.246',detectedAt:Date.now()};
const profile={id:'saved-jp',host:'219.100.37.224',port:443,proto:'tcp',config:'client\ndev tun\nproto tcp-client\nremote 219.100.37.224 443\n'};
const status=(id='saved-jp',host='219.100.37.224')=>({phase:'connected',profileId:id,server:{hostName:host,countryLong:'Unknown',countryShort:''},since:123});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture({servers=[],cached,lookup=async()=>known,config=profile.config}={}) {
 const saved=new Map([['saved-jp',{...profile,config,country:cached}],['other',{...profile,id:'other',host:'8.8.8.8'}]]);
 const writes=[];const updates=[];
 const c=new country.ManualCountryStatus({
  profiles:{resolve:id=>{if(!saved.has(id))throw Error('not found');return saved.get(id);},saveCountry:(id,value)=>{writes.push({id,value});saved.get(id).country=value;}},
  servers:()=>servers,publish:s=>updates.push(s),lookup
 });return {c,updates,writes,saved};
}
function mockHttps(t,body=response,{code=200,never=false,raw=false,type='application/json',unfinished=false}={}) {
 const calls=[];
 t.mock.method(https,'get',(url,options,callback)=>{
  const req=new EventEmitter();req.destroy=error=>{req.destroyed=true;if(error)process.nextTick(()=>req.emit('error',error));};calls.push({url,options,req});
  if(!never)process.nextTick(()=>{const res=unfinished?new Readable({read(){}}):Readable.from([raw?body:JSON.stringify(body)]);res.statusCode=code;res.headers={'content-type':type};calls[calls.length-1].res=res;callback(res);});
  return req;
 });return calls;
}
test('one exact HTTPS request validates Japan exit while retaining only country metadata',async t=>{
 const calls=mockHttps(t);const value=await country.lookupExitCountry(new AbortController().signal);
 assert.equal(calls.length,1);assert.equal(calls[0].url,'https://ipwho.is/');
 assert.deepEqual([value.countryLong,value.countryShort,value.exitIp],['Japan','JP','219.100.37.246']);
 assert.equal(value.source,'exit-ip');assert.equal('config' in value,false);
});
test('reject unsuccessful/invalid/private/malformed/oversized responses and redirects without retry',async t=>{
 for(const options of [
  {body:{...response,success:false}},{body:{...response,ip:'192.168.1.1'}},{body:{...response,ip:'not-ip'}},
  {body:{...response,ip:'2001:db8::1'}},{body:{...response,country_code:'XX'}},{body:{...response,country_code:'ZZ'}},
  {body:{...response,country:''}},{body:{...response,country:'Japan\nforged'}},
  {body:'invalid-json',raw:true},{body:'x'.repeat(65536),raw:true},{body:response,code:302},
  {body:response,code:429},{body:response,type:'text/html'}]) {
   const calls=mockHttps(t,options.body,options);
   await assert.rejects(()=>country.lookupExitCountry(new AbortController().signal));assert.equal(calls.length,1);
   t.mock.restoreAll();
 }
});
test('absolute timeout and cancellation abort a single request',async t=>{
 const calls=mockHttps(t,response,{never:true});
 await assert.rejects(()=>country.lookupExitCountry(new AbortController().signal,20),/time/i);
 assert.equal(calls.length,1);assert.equal(calls[0].req.destroyed,true);t.mock.restoreAll();
 const more=mockHttps(t,response,{never:true});const controller=new AbortController();
 const pending=country.lookupExitCountry(controller.signal);controller.abort();await assert.rejects(()=>pending,/cancel|abort/i);assert.equal(more.length,1);assert.equal(more[0].req.destroyed,true);
});
test('rejected HTTP status/content type closes the body and request immediately',async t=>{
 for(const options of [{code:503},{type:'text/html'}]) {
  const calls=mockHttps(t,response,{...options,unfinished:true});
  await assert.rejects(()=>country.lookupExitCountry(new AbortController().signal));
  assert.equal(calls[0].res.destroyed,true,'invalid body is not left draining without a deadline');
  assert.equal(calls[0].req.destroyed,true,'invalid request is closed');
  t.mock.restoreAll();
 }
});
test('detect only after connected, preserve endpoint, cache Japan and request once per connection',async()=>{
 let calls=0;const f=fixture({lookup:async()=>{calls++;return known;}});
 f.c.handle({...status(),phase:'connecting'},false);await tick();assert.equal(calls,0);
 const immediate=f.c.handle(status(),false);assert.equal(immediate.server.countryLong,'Unknown');
 await tick();assert.equal(calls,1);assert.equal(f.updates[0].server.hostName,'219.100.37.224');
 assert.equal(f.updates[0].server.countryLong,'Japan');assert.equal(f.updates[0].server.countryShort,'JP');
 assert.equal(f.updates[0].since,123);assert.equal(f.writes.length,1);
 assert.equal(f.c.handle(status(),false).server.countryLong,'Japan');await tick();assert.equal(calls,1);
 f.c.handle({phase:'disconnected'},false);f.c.handle(status(),false);await tick();assert.equal(calls,2);
});
test('exact VPN Gate host/IP + port + protocol metadata takes priority, conflicting metadata rejected',async()=>{
 const cfg=fs.readFileSync(path.join(__dirname,'fixtures/udp.ovpn'),'utf8').replace('vpn.example.com 1194','219.100.37.224 443').replace('proto udp','proto tcp-client');
 const gate={id:'gate-jp',ip:'219.100.37.224',hostName:'public-vpn-198',countryLong:'Japan',countryShort:'JP',proto:'tcp',configBase64:Buffer.from(cfg).toString('base64')};
 let calls=0;let f=fixture({servers:[gate],lookup:async()=>{calls++;return known;}});
 assert.equal(f.c.handle(status(),false).server.countryLong,'Japan');await tick();assert.equal(calls,0);assert.equal(f.writes[0].value.source,'vpngate');
 for(const other of [{...gate,configBase64:Buffer.from(cfg.replace('443','444')).toString('base64')},
  {...gate,configBase64:Buffer.from(cfg.replace('tcp-client','udp')).toString('base64')},
  {...gate,configBase64:Buffer.from(cfg.replace('219.100.37.224','219.100.37.225')).toString('base64')},
  {...gate,ip:'219.100.37.225',configBase64:Buffer.from(cfg.replace('219.100.37.224','219.100.37.225')).toString('base64')}]) {
   f=fixture({servers:[other]});assert.equal(f.c.handle(status(),true).server.countryLong,'Unknown');
 }
 f=fixture({servers:[gate,{...gate,countryLong:'United States',countryShort:'US'}]});
 assert.equal(f.c.handle(status(),true).server.countryLong,'Unknown');
});
test('split and route-nopull never geolocate or reuse full-tunnel exit cache',async()=>{
 let calls=0;const lookup=async()=>{calls++;return known;};
 for(const f of [fixture({cached:known,lookup}),fixture({cached:known,lookup,config:profile.config+'route-nopull\n'})]) {
   assert.equal(f.c.handle(status(),true).server.countryLong,'Unknown');await tick();assert.equal(f.writes.length,0);
 }
 const partial=fixture({cached:known,lookup,config:profile.config+'route-nopull\n'});
 assert.equal(partial.c.handle(status(),false).server.countryLong,'Unknown');await tick();assert.equal(calls,0);
});
test('service/storage failure retains connected status and last reliable country',async()=>{
 for(const cached of [undefined,known]) {
  const f=fixture({cached,lookup:async()=>{throw Error('fixture network failure');}});
  const s=f.c.handle(status(),false);await tick();assert.equal(s.phase,'connected');assert.equal(s.server.countryLong,cached?'Japan':'Unknown');assert.equal(f.updates.length,0);
 }
 const f=fixture();f.saved.clear();assert.equal(f.c.handle(status(),false).phase,'connected');
});
test('disconnect, switch and same-profile reconnect ignore delayed previous results and abort requests',async()=>{
 for(const next of [{phase:'disconnected'},status('other','8.8.8.8'),status()]) {
  let release;let signal;let calls=0;
  const f=fixture({lookup:s=>{calls++;if(calls===1)signal=s;return calls===1?new Promise(r=>release=r):Promise.reject(Error('new lookup fixture'));}});
  f.c.handle(status(),false);
  if(next.profileId==='saved-jp'){f.c.cancel();f.c.handle({...status(),phase:'connecting'},false);}
  f.c.handle(next,false);release(known);await tick();
  assert.equal(signal.aborted,true);assert.equal(f.updates.length,0);assert.equal(f.writes.length,0);
 }
});
test('original VPN Gate status is returned unchanged without detection',async()=>{
 const f=fixture({lookup:()=>{throw Error('must not query');}});const original={phase:'connected',server:{hostName:'public-vpn-198',countryLong:'Japan',countryShort:'JP'}};
 assert.strictEqual(f.c.handle(original,false),original);await tick();assert.equal(f.updates.length,0);
});
test('new engine connected timestamp refreshes same-profile reconnect and invalidates old exit result',async()=>{
 let release;const signals=[];
 const f=fixture({lookup:s=>{signals.push(s);return signals.length===1?new Promise(r=>release=r):Promise.reject(Error('new connection fixture'));}});
 f.c.handle(status(),false);
 f.c.handle({...status(),since:124},false);
 release(known);await tick();
 assert.equal(signals.length,2);assert.equal(signals[0].aborted,true);assert.equal(f.updates.length,0);assert.equal(f.writes.length,0);
});
test('country cache persists encrypted, reloads, survives rename, preserves config and supports legacy profiles',()=>{
 const {ProfileStore}=require('../dist/main/profiles');
 const root=path.join(__dirname,'../.cache/tests');fs.mkdirSync(root,{recursive:true});const dir=fs.mkdtempSync(path.join(root,'country-'));
 // Existing storage crypto contract tested separately with actual Windows DPAPI.
 const crypto=require('node:crypto');const key=crypto.randomBytes(32);
 const secure={isEncryptionAvailable:()=>true,encryptString:s=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);const b=Buffer.concat([c.update(s),c.final()]);return Buffer.concat([iv,c.getAuthTag(),b]);},decryptString:b=>{const d=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()]).toString();}};
 try {
  const store=new ProfileStore(dir,secure);const p=store.import(fs.readFileSync(path.join(__dirname,'fixtures/udp.ovpn')),'Japan filename is not evidence');
  const before=store.resolve(p.id);assert.equal(before.country,undefined);
  store.saveCountry(p.id,known);const reloaded=new ProfileStore(dir,secure);reloaded.rename(p.id,'Renamed');
  assert.equal(reloaded.resolve(p.id).country.countryShort,'JP');assert.equal(reloaded.resolve(p.id).config,before.config);
  assert.equal(fs.readFileSync(path.join(dir,'profiles.json'),'utf8').includes('Japan'),false);
  assert.equal('config' in reloaded.list()[0],false);
  assert.throws(()=>reloaded.saveCountry(p.id,{...known,countryShort:'XX'}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
