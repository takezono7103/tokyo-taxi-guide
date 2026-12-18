import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const h=fs.readFileSync(new URL('./taxi_cockpit_v070_rc99_test.html',import.meta.url),'utf8'),ctx=vm.createContext({window:{}});
const start=h.indexOf('window.taxiRc2kData=');vm.runInContext(h.slice(start,h.indexOf('</script>',start)),ctx);
for(const id of ['learn070Engine','rc65Core','rc72Core','rc83Core','rc86Core','rc90Core','rc70Core','rc64Core','rc63Core','rc73Core'])vm.runInContext(h.match(new RegExp('<script id="'+id+'">([\\s\\S]*?)<\\/script>'))[1],ctx);
const {taxiRc65:S,taxiRc72:E,taxiRc83:D,taxiRc86:B,taxiRc90:C,taxiLearn070:L,taxiRc70Core:G,taxiRc63:Q,taxiRc73:P}=ctx.window;
const trial='2026-09-04',solo='2026-09-07',short='2026-09-08',missing='2026-09-09';
const day=(d,kind,rides,gross,minutes)=>({d,kind,rides,gross,net:Math.round(gross/1.1),minutes});
const ride=(d,n)=>({d,n,scope:'full',fare:1100,place:'港区新橋',at:d+'T08:00:00+09:00',end:d+'T08:10:00+09:00'});
const a={daily:[day(trial,'通常',30,88000,600),day(solo,'通常',1,1100,600),day(short,'途中終了・勤務回数対象外',1,1100,200),day(missing,'通常',1,1100,600)],rides:[ride(solo,1),ride(short,1),ride(missing,1)],routeDays:[{d:solo},{d:short}],transitions:[]};
const before=JSON.stringify(a),s=S.analyze(a),m=S.monthReport(a,'2026-09',{today:'2026-09-15'}),d=D.archive(a);
assert.equal(s.summary.n,2);assert.equal(s.detail.n,2);assert.equal(m.count,2);assert.equal(m.partial,1);assert.equal(m.total,3000);assert.equal(d.daily,4);
assert.equal(d.operationalDates.length,3);assert.equal(d.excludedDates[0],trial);assert.equal(d.lack.length,0);assert.equal(d.noGps.length,1);assert.equal(d.noGps[0],missing);assert.equal(B.details(a).length,3);assert(B.details(a).find(r=>r.d===short).gps);assert.equal(C.filter(a,[]).archive.daily.length,3);assert.equal(C.filter(a,[],trial,trial).archive.daily.length,0);assert.equal(L.build(a,()=> 'A').days,2);
assert.equal(G.coverage({d:{out:short+'T08:00:00+09:00',back:short+'T12:00:00+09:00',distance:80},r:{observedMinutes:240,km:80}}).timePct,100);
assert.equal(JSON.stringify(a),before);assert(h.includes('本格運用開始日'));assert(h.includes('原因未確認'));assert(h.includes("sets['営業日報日付']=a.dates"));
if(process.argv[2]){const b=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),r=D.archive(b.archive),o=JSON.stringify(b.archive);assert.equal(r.daily,44);assert.equal(r.operationalDates.length,43);assert.equal(r.excludedDates[0],trial);assert.equal(r.noGps.length,8);assert.equal(r.lack.length,1);assert.equal(r.lack[0],'2026-11-08');assert.equal(S.monthReport(b.archive,'2026-11').partialNet,5640);assert.equal(JSON.stringify(b.archive),o);console.log('actual older backup:',r.daily,r.operationalDates.length,r.lack,r.noGps);}
if(process.argv[3]){const j=JSON.parse(fs.readFileSync(process.argv[3],'utf8')),rs=j.dayDetails.filter(r=>r.d>='2026-09-07');assert.equal(j.dayDetails.length,44);assert.equal(rs.length,43);assert.equal(rs.filter(r=>r.expected>0&&r.full!==r.expected).length,0);assert.equal(rs.filter(r=>r.expected>0&&!r.gps).length,8);assert.equal(rs.filter(r=>r.kind==='通常').length,42);console.log('rc90 actual diagnostic projected: saved 44 / operational 43 / normal 42 / no detail missing / GPS missing 8');}
console.log('PASS rc91: training excluded, half-day coverage measured against actual shift, partial income retained, raw data preserved');
