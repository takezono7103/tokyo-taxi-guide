import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const h=fs.readFileSync(new URL('./cockpit-emergency/index.html',import.meta.url),'utf8'),main=fs.readFileSync(new URL('./taxi_cockpit_v081_test.html',import.meta.url),'utf8'),sw=fs.readFileSync(new URL('./cockpit-emergency/sw.js',import.meta.url),'utf8');
const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},ctx=vm.createContext({setTimeout,clearTimeout,storage});
vm.runInContext(h.match(/<script id="emergencyCore">([\s\S]*?)<\/script>/)[1],ctx);
// Previous diagnostic is read-only and unknown is distinct from 0.
data.set('taxi_rc86_diagnostic_summary_v1',JSON.stringify({schema:'taxi-rc86-summary-v1',checkedAt:'2026-12-25T00:00:00Z',metrics:{営業日報:46,乗降明細:1350,secret:'must not expose'}}));
const a=vm.runInContext('readDiagnostic(storage)',ctx);assert.equal(a.metrics.営業日報,46);assert.equal(a.metrics.secret,undefined);assert.equal(a.metrics.予約登録日数,undefined);
const before=data.get('taxi_rc86_diagnostic_summary_v1');
vm.runInContext("appendNote(storage,'2026-12-27',35000,'休憩20分','2026-12-27T02:00:00Z')",ctx);
assert.equal(data.get('taxi_rc86_diagnostic_summary_v1'),before);assert.equal(data.size,2);assert.equal(vm.runInContext('notes(storage).length',ctx),1);assert.throws(()=>vm.runInContext("appendNote(storage,'2026-02-30',0,'x','2026-12-27T02:00:00Z')",ctx));
ctx.row={rev:1,data:{schema:'reservation-demand-aggregate-v1',dates:['2026-12-27'],daily_counts:{'2026-12-27':{listed_rows:20,pickup_present:18}},counts:{listed_rows:20,pickup_present:18}}};assert.equal(vm.runInContext('reservationSummary(row).pickup',ctx),18);ctx.row.data.counts.listed_rows=21;assert.throws(()=>vm.runInContext('reservationSummary(row)',ctx));
assert.match(h,/transaction\('aggregate','readonly'\)/);assert.match(h,/req\.transaction\.abort\(\)/);assert.doesNotMatch(h,/\.deleteDatabase\(|\.createObjectStore\(|localStorage\.clear\(/);
assert.match(main,/navigator\.serviceWorker\.register\(script,\{scope:shell,updateViaCache:'none'\}\)/);assert.match(main,/source\.overlayError\|\|!window\.taxiRc2kData\?\.valid\(data\)/);assert.match(main,/旧連携要確認/);
const origin='https://example.test',scope=origin+'/cockpit-emergency/',calls={},stored=new Map();
const response=(body=h,url=scope,redirected=false)=>({ok:true,url,redirected,headers:new Headers({'Content-Type':'text/html; charset=utf-8'}),clone(){return this},async text(){return body}});
let serverResponse=response(),claimed=0,skipped=0;
const worker=vm.createContext({URL,Request,Response,caches:{open:async n=>({put:async(k,v)=>stored.set(k,v),match:async k=>stored.get(k)})},fetch:async()=>{if(serverResponse instanceof Error)throw serverResponse;return serverResponse},self:{location:{href:scope+'sw.js'},addEventListener:(name,f)=>calls[name]=f,clients:{claim:async()=>claimed++},skipWaiting:async()=>skipped++}});
vm.runInContext(sw,worker);
async function event(name,req){let p=null;calls[name]({request:req,waitUntil:x=>p=x,respondWith:x=>p=x});return p;}
await event('install');await event('activate');assert.equal(stored.size,1);assert.equal(skipped,1);assert.equal(claimed,1);
for(const url of [origin+'/',origin+'/api/odpt/summary',scope+'sw.js',scope+'?token=oops'])assert.equal(await event('fetch',{method:'GET',mode:'navigate',url}),null);
assert.equal(await event('fetch',{method:'GET',mode:'cors',url:scope}),null);
serverResponse=new Error('network outage');assert.equal(await event('fetch',{method:'GET',mode:'navigate',url:scope}),stored.get(scope));
stored.clear();assert.equal((await event('fetch',{method:'GET',mode:'navigate',url:scope})).status,503);
serverResponse=response('<html>Sign in</html>',origin+'/login',true);await assert.rejects(event('install'));assert.equal(stored.size,0);
serverResponse=response('<html>Sign in</html>');await assert.rejects(event('install'));assert.equal(stored.size,0);
console.log('PASS v081 emergency core: local summary, independent notes, validation, scoped offline response, no API/main interception, reject auth response');
