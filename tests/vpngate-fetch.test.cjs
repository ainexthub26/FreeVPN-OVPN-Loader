// Server list download: every mirror, one retry round, every reason in the error.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fetchServers}=require('../dist/main/vpngate');
const cfg=Buffer.from('client\nproto tcp\nremote 1.2.3.4 443\n'+'x'.repeat(120)).toString('base64');
const csv='*vpn_servers\n#HostName,IP,Score,Ping,Speed,CountryLong,CountryShort,NumVpnSessions,Uptime,TotalUsers,TotalTraffic,LogType,Operator,Message,OpenVPN_ConfigData_Base64\n'+
 `vpn1,1.2.3.4,100,10,100000000,Japan,JP,5,3600000,1,1,2weeks,op,msg,${cfg}\n`;

test('a blip on every mirror is retried once, then the list loads',async()=>{
 let calls=0;
 const get=async(url)=>{calls++; if(calls<=2) throw new Error('read ECONNRESET'); return csv;};
 const list=await fetchServers(get,1);
 assert.equal(list.length,1); assert.equal(list[0].countryShort,'JP'); assert.equal(calls,3);
});

test('when everything fails, the error names each mirror and explains a redirect',async()=>{
 const get=async(url)=>{ if(url.includes('www.')) throw new Error('request timed out'); throw new Error(`HTTP 302 from ${url}`); };
 await assert.rejects(()=>fetchServers(get,1),(e)=>{
  assert.match(e.message,/www\.vpngate\.net: request timed out/);
  assert.match(e.message,/vpngate\.net: HTTP 302 \(redirected away from the server list\)/);
  assert.match(e.message,/try ↻ Refresh/);
  return true;
 });
});

test('an empty answer counts as a failure, not as an empty server list',async()=>{
 await assert.rejects(()=>fetchServers(async()=>'*vpn_servers\n',1),/server list was empty/);
});
