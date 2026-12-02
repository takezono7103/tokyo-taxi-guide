(() => {'use strict';
const root=document.getElementById('highwaySearchV054');if(!root)return;
const $=id=>document.getElementById('hw54-'+id), db=window.TAXI_HIGHWAY_DB||[], fixed=[['渋谷','渋谷駅'],['池袋','池袋駅'],['上野','上野駅'],['東京駅','東京駅'],['新宿','新宿駅'],['有明','東京ビッグサイト'],['品川','品川駅'],['六本木','六本木交差点'],['銀座','銀座四丁目交差点'],['お台場','フジテレビ本社'],['豊洲','豊洲駅'],['横浜','横浜駅']];
let test=null,active=null,seq=0,controller=null,demoMode=false,diagnostic=null;
const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
function status(t,w=false){$('status').textContent=t;$('status').classList.toggle('warn',w)}
function position(){const t=window.taxiViewGPS?.scenario();if(t)return {lat:t.lat,lng:t.lon,label:'共通テストGPS（'+t.name+'）',simulated:true};if(test)return {...test,label:'仮現在地（六本木）'};const p=window.taxiHighwayPositionV054;if(p?.mode==='on'&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Number.isFinite(p.fixAt)&&Date.now()-p.fixAt<30000&&p.fixAt<=Date.now()+1000)return {...p,label:'メインGPS'};return null}
function refresh(){const p=position();$('gps').textContent=p?((test||p.simulated)?'仮位置':'GPS OK'):'GPS 待ち';$('origin').textContent=p?`${p.label} ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`:'メインGPS待ち／メインGPS取得を押す';}
const tab=document.querySelector('[data-tab="highwaySearchV054"]');
function visibleRefresh(){if(root.classList.contains('active')&&!document.hidden)refresh()}
document.addEventListener('taxi:highway-position-v054',visibleRefresh);window.addEventListener('focus',visibleRefresh);setInterval(visibleRefresh,3000);tab.addEventListener('click',refresh);refresh();
$('loc').onclick=()=>{demoMode=false;test=null;invalidate();modeLabel();refresh();if(window.taxiViewGPS?.scenario()){test={common:true};refresh();status('共通テストGPS取得済み。行き先を選択してください。',true);return;}if(position()){status('メインGPS取得済み。行き先を選択してください。');return}const on=document.getElementById('dash-gps-on');if(on&&!on.disabled)on.click();status('メインGPSの測位待ちです。GPS OKになったら行き先を選択してください。')};
function rows(id,items){const el=$(id);el.replaceChildren();for(let i=0;i<2;i++){const x=items[i],r=node('div','','result');r.append(node('small','第'+(i+1)));const n=node('div',x?.name||'候補なし','name');if(x){if(Number.isFinite(x.bestSeconds))n.append(node('span','この入口の取得最短 '+fmtTime(x.bestSeconds),'hw523-eta'));n.append(node('span',x.note||'','sub'));}r.append(n,node('div',x&&Number.isFinite(x.m)?(x.m/1000).toFixed(1)+' km':'—','km'));el.append(r)}}
const diagButton=node('button','仮位置の検索診断JSONを保存');diagButton.type='button';diagButton.disabled=true;diagButton.style.cssText='margin:8px 0;width:100%;padding:8px';$('routes').append(diagButton);diagButton.onclick=()=>{if(!diagnostic||!test)return;const blob=new Blob([JSON.stringify(diagnostic,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='highway_diagnostic_v0541_'+Date.now()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)};
const bestRoute=document.getElementById('hw514-best-route'),bestMetrics=document.getElementById('hw514-best-metrics'),historyList=document.getElementById('hw514-history-list');
const history=[];
function drawHistory(){historyList.replaceChildren();if(!history.length){historyList.append(node('small','検索履歴なし'));return;}for(const q of history){const b=node('button',q);b.type='button';b.onclick=()=>dest(q,false);historyList.append(b);}}
function remember(q){const i=history.indexOf(q);if(i>=0)history.splice(i,1);history.unshift(q);history.splice(5);drawHistory();}
document.getElementById('hw514-history-clear').onclick=()=>{history.length=0;drawHistory()};drawHistory();
function drawBest(r){bestRoute.textContent=r?r.entry.name+' → '+r.exit.name:'—';bestMetrics.textContent=r?(r.total/1000).toFixed(1)+' km ／ 約'+Math.round(r.seconds/60)+'分':'—';}
const comparison=document.getElementById('hw518-comparison'),compareBody=document.getElementById('hw518-compare-body');
function fmtTime(n){return Number.isFinite(n)?(n===0?'0分':n<60?'約'+Math.round(n)+'秒':'約'+(n/60).toFixed(1)+'分'):'未取得'}
function drawComparison(routes){
 compareBody.replaceChildren();comparison.hidden=!routes.length;if(!routes.length)return;
 const picks=rank(routes,'entry');const choices=picks.map(x=>{const best=routes.find(r=>sameCandidate(x,r.entry));return {x,r:best||routes[x.routeIndex]};}).filter(x=>x.r);
 const fastest=Math.min(...choices.map(x=>x.r.seconds));
 for(const [i,{x,r}] of choices.entries()){
  const card=node('div','','hw518-card');const routeNo=routes.indexOf(r)+1;
  card.append(node('div',`入口第${i+1}：${x.name} → ${r.exit.name}`,'hw518-title'),node('small',`比較経路${routeNo}（この入口の取得最短時間）`));
  const b=r.breakdown;const meters=[r.entry.m,Math.max(0,r.total-r.entry.m-r.exit.m),r.exit.m];
  const labels=['入口まで','入口～出口'+(b?.mixed?'（一般道含む）':''),'出口から目的地'];
  for(let j=0;j<3;j++){
   const line=node('div','','hw518-line');line.append(node('span',labels[j]),node('span',(meters[j]/1000).toFixed(1)+' km'),node('strong',fmtTime(b?.segments[j]?.seconds)));card.append(line);
  }
  const total=node('div','','hw518-line hw518-total');total.append(node('strong','合計（HERE）'),node('span',(r.total/1000).toFixed(1)+' km'),node('strong',fmtTime(r.seconds)));card.append(total);
  card.append(node('small',connectionText(r.connections)),node('small',junctionText(r.connections)));
  card.append(node('small',r.seconds===fastest?'表示した入口の最短時間': '最短候補との差 ＋'+fmtTime(r.seconds-fastest).replace('約','')));
  if(!b?.complete)card.append(node('small','一部または全区間の時間データ未取得。距離按分なし。'));
  else if(b.delta!==0)card.append(node('small',`区間合計とHERE総時間の差：${b.delta>0?'+':''}${b.delta}秒（按分なし）${b.consistent?'':'・要確認'}`));
  compareBody.append(card);
 }
 if(!choices.length)compareBody.append(node('small','比較可能な入口がありません。'));
}
// v0.5.23: compare a single explicit highway/toll-avoid route, using the same departure time.
const surfacePanel=document.getElementById('hw519-surface'),surfaceBody=document.getElementById('hw519-body');
function drawSurface(result,best){
 surfacePanel.hidden=!result;surfaceBody.replaceChildren();if(!result)return;
 if(result.state!=='ok'){surfaceBody.append(node('div',result.message));return;}
 const add=(label,r)=>{const line=node('div','','hw519-line');line.append(node('span',label),node('span',(r.total/1000).toFixed(1)+' km'),node('strong',fmtTime(r.seconds)));surfaceBody.append(line);};
 if(best)add('高速利用（取得最短）',best);add('一般道（高速・有料回避）',result);
 if(!best){surfaceBody.append(node('small','比較できる高速候補なし。短縮時間は未算出。'));return;}
 const delta=result.seconds-best.seconds;
 const line=node('div',delta>0?'高速利用で '+fmtTime(delta)+'短縮':delta<0?'一般道の方が '+fmtTime(-delta)+'早い':'予測時間は同じ','hw519-delta');surfaceBody.append(line);
}
// v0.5.27: derive reference road names and departure bearing from the SAME accepted route.
// No extra request, no turn instructions, no storage of geometry or names.
function forecastRouteHint(sections){
 const roads=[];let last='',more=false;
 for(const sec of sections){for(const sp of sec.spans||[]){
  if(!(sp.length>0))continue;
  const names=(sp.names||[]).filter(n=>typeof n?.value==='string'&&n.value.trim());
  const chosen=names.find(n=>/^ja(?:-|$)/i.test(n.language||''))||names[0];
  const name=(chosen?.value||'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,80);
  if(!name){last='';continue;}if(name===last)continue;last=name;
  if(roads.length<3)roads.push(name);else more=true;
 }}
 // Approximate bearing over first 60m of the returned geometry, not vehicle heading.
 let heading=null;try{
  const pts=decode(sections[0].polyline),a=pts[0];let walked=0;
  for(let i=1;i<pts.length;i++){
   const prev=pts[i-1],cur=pts[i],d=distance(prev,cur);if(!Number.isFinite(d)||d<=0)continue;
   if(walked+d>=60){const k=(60-walked)/d,b={lat:prev.lat+(cur.lat-prev.lat)*k,lng:prev.lng+(cur.lng-prev.lng)*k};
    if(distance(a,b)>=30){const rad=Math.PI/180,dl=(b.lng-a.lng)*rad,la=a.lat*rad,lb=b.lat*rad;
     const deg=(Math.atan2(Math.sin(dl)*Math.cos(lb),Math.cos(la)*Math.sin(lb)-Math.sin(la)*Math.cos(lb)*Math.cos(dl))/rad+360)%360;
     if(Number.isFinite(deg))heading=['北','北東','東','南東','南','南西','西','北西'][Math.round(deg/45)%8];}
    break;}walked+=d;
  }
 }catch(_){}
 return {roads,more,heading};
}
function parseSurface(raw,withHint=false){
 const out=[];for(const route of raw?.routes||[]){
  const bad=n=>n?.severity==='critical'||/^violated/i.test(n?.code||'');
  if((route.notices||[]).some(bad)||!Array.isArray(route.sections)||!route.sections.length)continue;
  let total=0,seconds=0,ok=true;
  for(const sec of route.sections){
   const len=sec.summary?.length,dur=sec.summary?.duration,spans=sec.spans;
   if((sec.notices||[]).some(bad)||!Number.isFinite(len)||len<0||!Number.isFinite(dur)||dur<0||!Array.isArray(spans)||!spans.length||!sec.polyline||(sec.transport?.mode&&sec.transport.mode!=='car')||(sec.type&&sec.type!=='vehicle')){ok=false;break;}
   let pts;try{pts=decode(sec.polyline)}catch(_){ok=false;break;}
   if(!spans.some(sp=>Array.isArray(sp.streetAttributes))){ok=false;break;}
   let sum=0,prev=-1;for(const sp of spans){
    const attrs=sp.streetAttributes??[],access=sp.accessAttributes??[],names=sp.names??[];
    if(!Array.isArray(attrs)||!Array.isArray(access)||!Array.isArray(names)||!Number.isFinite(sp.length)||sp.length<0||!Number.isInteger(sp.offset)||sp.offset<=prev||sp.offset>=pts.length||(prev===-1&&sp.offset!==0)||attrs.some(a=>/motorway|controlledAccessHighway|tollRoad|ferry/i.test(String(a)))||access.some(a=>/tollRoad/i.test(String(a)))||names.some(n=>/首都高|首都高速|Shuto Expressway|Metropolitan Expressway/i.test(n?.value||''))){ok=false;break;}
    prev=sp.offset;sum+=sp.length;
   }
   if(!ok||Math.abs(sum-len)>Math.max(5,len*.005)){ok=false;break;}total+=len;seconds+=dur;
  }
  if(ok)out.push({state:'ok',total,seconds,...(withHint?{hint:forecastRouteHint(route.sections)}:{})});
 }
 return out.sort((a,b)=>a.seconds-b.seconds)[0]||{state:'unverified',message:'一般道のみの経路を確認できません。回避違反・高速／有料区間・道路属性不足などの可能性。短縮時間は未算出。'};
}
async function getSurface(p,d,key,signal,connection,outcome){
 if(signal.aborted)return {state:'error',message:'一般道比較：中断・時間切れ'};
 if(connection.mode==='worker'&&!connection.surfaceAvoid)return {state:'error',message:'一般道比較：Worker v0.5.19への更新が必要です。高速検索結果は保持します。'};
 const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,12000);signal.addEventListener('abort',abort,{once:true});
 try{const u=new URL('https://router.hereapi.com/v8/routes');u.search=new URLSearchParams({departureTime:outcome.departureTime,transportMode:'car',origin:`${p.lat},${p.lng}`,destination:`${d.lat},${d.lng}`,apiKey:key,routingMode:'fast',return:'summary,polyline',spans:'streetAttributes,length,names',lang:'ja-JP','avoid[features]':outcome.mode==='簡易'?'controlledAccessHighway,tollRoad':'uTurns,controlledAccessHighway,tollRoad'});const raw=await fetchJson(u,c.signal,'一般道比較',connection);const result=parseSurface(raw);if(result.state!=='ok'){const warnings=(raw.routes||[]).flatMap(blockingNotices);if(warnings.length)result.message='一般道比較：'+[...new Set(warnings.map(warningLabel))].join('／')+'。短縮時間は未算出。';}return result;}catch(e){return {state:'error',message:'一般道比較：'+(e.name==='AbortError'?'取得時間切れ・中断':e.message||'取得失敗')+'。高速検索結果は保持します。'};}finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
}
const validationPanel=document.getElementById('hw523-check'), vEl=id=>document.getElementById('hw523-'+id);
let validationSnapshot=null;
function makeValidationSnapshot(routes,departureTime,mode,connection,surface){
 const clean=x=>({name:x?.name||'名称未確認',direction:x?.direction??null,number:x?.number??null,meters:Number.isFinite(x?.m)?x.m:null});
 return {version:'0.5.41',departureTime,positionMode:mode,connectionMode:connection,routes:routes.map((r,i)=>({routeNumber:i+1,entry:clean(r.entry),exit:clean(r.exit),meters:r.total,seconds:r.seconds,segments:r.breakdown?.segments?.map(x=>({meters:x.m,seconds:x.seconds??null}))??null})),surface:surface?.state==='ok'?{meters:surface.total,seconds:surface.seconds}:null};
}
function validationReset(){validationSnapshot=null;validationPanel.hidden=true;validationPanel.open=false;vEl('route').replaceChildren();for(const k of ['nav-time','nav-km','actual'])vEl(k).value='';for(const k of ['match','entry','exit'])vEl(k).value='unknown';vEl('context').textContent='';vEl('validation-result').textContent='';vEl('export').disabled=true;}
function validationStart(routes,departureTime,mode,connection,surface){if(!routes.length)return;validationSnapshot=makeValidationSnapshot(routes,departureTime,mode,connection,surface);vEl('route').replaceChildren(...validationSnapshot.routes.map(r=>{const o=node('option',`経路${r.routeNumber}：${r.entry.name} → ${r.exit.name} ／ ${fmtTime(r.seconds)}`);o.value=String(r.routeNumber);return o;}));vEl('context').textContent=(mode==='test'?'仮位置・練習用':'GPS検索・検証用')+' ／ 検索出発時刻 '+new Date(departureTime).toLocaleString('ja-JP');validationPanel.hidden=false;validationUpdate();}
function validationRecord(snapshot,routeNo,values){
 if(!snapshot)return null;const r=snapshot.routes.find(r=>r.routeNumber===routeNo);if(!r)return null;
 function num(value,max){if(value==='')return null;const n=Number(value);if(!Number.isFinite(n)||n<0.1||n>max)throw Error('入力値の範囲を確認してください。');return n;}
 const choice=(x,allowed)=>allowed.includes(x)?x:'unknown';
 const match=choice(values.match,['same','different','unknown']),entry=choice(values.entry,['match','different','unknown']),exit=choice(values.exit,['match','different','unknown']);
 const navMinutes=num(values.navTime,1440),navKm=num(values.navKm,2000),actualMinutes=num(values.actual,1440);
 if(navMinutes===null&&navKm===null&&actualMinutes===null&&entry==='unknown'&&exit==='unknown')return null;
 const comparable=match==='same';
 return {version:snapshot.version,departureTime:snapshot.departureTime,positionMode:snapshot.positionMode,connectionMode:snapshot.connectionMode,here:r,surface:snapshot.surface,observed:{condition:match,navMinutes,navKm,actualMinutes,entry,exit},difference:{navSeconds:comparable&&navMinutes!==null?Math.round(navMinutes*60-r.seconds):null,navMeters:comparable&&navKm!==null?Math.round(navKm*1000-r.meters):null,actualSeconds:comparable&&actualMinutes!==null&&entry==='match'&&exit==='match'&&snapshot.positionMode==='gps'?Math.round(actualMinutes*60-r.seconds):null}};
}
function currentValidation(){return validationRecord(validationSnapshot,Number(vEl('route').value),{match:vEl('match').value,navTime:vEl('nav-time').value,navKm:vEl('nav-km').value,actual:vEl('actual').value,entry:vEl('entry').value,exit:vEl('exit').value});}
function validationUpdate(){try{const r=currentValidation();vEl('export').disabled=!r;if(!r){vEl('validation-result').textContent='比較値または出入口の確認結果を入力してください。';return;}const diff=n=>n===null?'比較保留':(n>0?'+':n<0?'−':'')+(Math.abs(n)/60).toFixed(1)+'分';vEl('validation-result').textContent='NAVITIME − HERE：'+diff(r.difference.navSeconds)+' ／ 実走 − HERE：'+diff(r.difference.actualSeconds)+'（同条件のみ。実走差はGPS検索・入口出口一致時のみ）';}catch(e){vEl('export').disabled=true;vEl('validation-result').textContent=e.message;}}
for(const k of ['match','nav-time','nav-km','actual','entry','exit'])vEl(k).addEventListener('input',validationUpdate);
vEl('route').addEventListener('change',()=>{for(const k of ['nav-time','nav-km','actual'])vEl(k).value='';for(const k of ['match','entry','exit'])vEl(k).value='unknown';validationUpdate();});
vEl('export').onclick=()=>{try{const r=currentValidation();if(!r)return;const url=URL.createObjectURL(new Blob([JSON.stringify(r,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='highway_validation_v0523_'+Date.now()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(e){vEl('validation-result').textContent='保存できません：'+e.message;}};
function clear(){document.getElementById('hw540-near-panel').open=false;document.getElementById('hw540-near-results').textContent='目的地を検索すると表示します。';validationReset();drawBest(null);drawComparison([]);drawSurface(null);diagnostic=null;diagButton.disabled=true;rows('entries',[]);rows('exits',[]);$('routeList').replaceChildren();$('routes').open=false;$('trafficSummary').textContent='経路検索後に取得します。';$('trafficList').replaceChildren();}clear();
function invalidate(){seq++;controller?.abort();active=null;$('search').disabled=false;clear();const t=document.getElementById('hw522-trace-body');if(t)t.textContent='未検索';for(const id of ['hw522-top-connection','hw515-connection']){const e=document.getElementById(id);if(e)e.textContent='HERE：検索時に接続方式を確認';}}
function selected(){const q=$('q').value.trim();for(const b of root.querySelectorAll('[data-dest]'))b.classList.toggle('sel',b.dataset.dest===q);$('dom').classList.toggle('sel',/^羽田空港 第[12]ターミナル$/.test(q));$('selectedDest').textContent=q||'未選択';}
function dest(q,isFixed=false){$('q').value=q;selected();run(isFixed)}
for(const [label,q] of fixed){const b=node('button',label);b.dataset.dest=q;$('fixed').append(b)}
for(const b of root.querySelectorAll('[data-dest]'))b.onclick=()=>{$('terminal').open&&$('terminal').close();dest(b.dataset.dest,true)};
$('dom').onclick=()=>{$('terminal').showModal()};$('cancel').onclick=()=>$('terminal').close();$('form').onsubmit=e=>{e.preventDefault();run()};$('q').oninput=()=>{invalidate();selected();status('行き先を入力後、検索を押してください。')};
$('clear').onclick=()=>{invalidate();status('検索結果をクリアしました。')};$('testOrigin').onclick=()=>{invalidate();demoMode=false;modeLabel();if(window.taxiViewGPS?.scenario()){test={common:true};refresh();status('共通テストGPS使用中。総合で位置を変更してください。',true);return;}test={lat:35.6631,lng:139.7315};refresh();status('六本木の仮位置です。実車の判断には使わないでください。',true)};
$('voice').onclick=()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){status('音声認識非対応。iPadキーボードの音声入力を利用してください。',true);return}try{const r=new R();r.lang='ja-JP';r.onresult=e=>{$('q').value=e.results[0][0].transcript;invalidate();selected();status('入力を確認して検索してください。')};r.onerror=()=>status('音声入力に失敗しました。文字入力も利用できます。',true);r.start()}catch(_){status('音声入力を開始できません。',true)}};
// v0.5.36: report rejected routes without changing acceptance checks.
function blockingNotices(route){return [...(route.notices||[]),...(route.sections||[]).flatMap(s=>s.notices||[])].filter(n=>n?.severity==='critical'||/^violated/i.test(n?.code||''));}
function warningLabel(n){if(n.code==='violatedVehicleRestriction')return '車両通行規制違反'+((n.details||[]).some(d=>d.timeDependent===true)?'（時間帯による規制）':'');if(n.code==='violatedAvoidFeature')return '回避条件に違反';return '重大な経路警告（'+String(n.code||'種別不明').slice(0,100)+'）';}
function rejectReason(route){const ns=blockingNotices(route);if(ns.length)return [...new Set(ns.map(warningLabel))].join('／');return '高速区間なし・経路属性不足・経路整合性未確認のいずれか';}
function upcomingTestTime(t,now=Date.now()){if(!t||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)||!Number.isInteger(t.day)||t.day<0||t.day>6)return null;const local=new Date(now+9*3600000),[h,m]=t.time.split(':').map(Number);let day=(t.day-local.getUTCDay()+7)%7;let target=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+day,h,m)-9*3600000;if(target<=now)target+=7*86400000;return new Date(target).toISOString();}
const testTimePanel=document.getElementById('hw535-time-panel'),testTimeCheck=document.getElementById('hw535-use-time'),testTimeLabel=document.getElementById('hw535-time-label');
function futureTime(){return testTimeCheck.checked?upcomingTestTime(window.taxiViewGPS?.scenario()):null;}
function timeUI(){const t=window.taxiViewGPS?.scenario();testTimePanel.hidden=!t;if(!t)testTimeCheck.checked=false;const d=futureTime();testTimeLabel.textContent=d?'次の指定曜日・時刻：'+new Date(d).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' JST／将来時刻の予測・実車使用不可':'通常は現時刻で検索します。';}
testTimeCheck.addEventListener('change',()=>{invalidate();timeUI();modeLabel();});
function modeLabel(){timeUI(); $('mode').textContent=window.taxiViewGPS?.scenario()?(futureTime()?'共通テストGPS／指定未来時刻':'共通テストGPS／現時刻の検索'):demoMode?'デモ中（実経路ではありません）':'実検索モード'; $('demo').textContent=demoMode?'デモ終了・実検索へ':'デモ開始'; $('mode').classList.toggle('warn',demoMode||!!window.taxiViewGPS?.scenario()); }
function demoResult(q){
  // No synthetic navigation candidates: only clearly labelled UI test fixtures.
  const isHaneda=/^羽田空港 第[123]ターミナル$/.test(q);
  const entries=isHaneda?[{name:'飯倉',m:800,note:'画面見本・実経路ではない'},{name:'芝公園',m:2000,note:'画面見本・実経路ではない'}]:[{name:'試験入口 A',m:800,note:'架空の表示テスト'},{name:'試験入口 B',m:2000,note:'架空の表示テスト'}];
  const exits=q==='羽田空港 第1ターミナル'?[{name:'空港中央',m:700,note:'画面見本・実経路ではない'},{name:'空港西',m:2000,note:'画面見本・実経路ではない'}]:[{name:'試験出口 A',m:700,note:q+'／架空の表示テスト'},{name:'試験出口 B',m:2000,note:q+'／架空の表示テスト'}];
  rows('entries',entries);rows('exits',exits);status('【デモ】'+q+'｜画面操作の確認用。候補名・距離は仮データ。実車利用不可。',true);
}
$('demo').onclick=()=>{invalidate();demoMode=!demoMode;modeLabel();selected();if(demoMode){const q=$('q').value.trim();if(q)demoResult(q);else status('【デモ】行き先を選択してください。',true)}else status('実検索に戻りました。行き先を選択または検索してください。')};
document.addEventListener('taxi:test-position-change',()=>{invalidate();testTimeCheck.checked=false;test=window.taxiViewGPS?.scenario()?{common:true}:null;demoMode=false;modeLabel();refresh();status(test?'共通テストGPS／現時刻の検索。実車利用不可。':'テスト終了／実GPS待ち',!!test);});
modeLabel();selected();
// One shared credential, optional device-local persistence isolated from existing backup stores.
const mainKey=document.getElementById('pgHereKey'),localKey=$('key'),keyStatus=document.getElementById('hw59-api-status'),mainStatus=document.getElementById('hw59-main-status');
let sharedKey='',saved=false,verified=false,revision=0,storageQueue=Promise.resolve(),keyMessage='';
const controls=['hw59-save','hw59-main-save','hw59-clear','pgClearHere'].map(id=>document.getElementById(id)).filter(Boolean);
function keyUI(){const label='HERE：'+(sharedKey?(saved?'端末保存済み':'一時入力済み')+(verified?'・経路通信成功':'・通信未確認'):'キー未設定')+(keyMessage?'｜'+keyMessage:'');for(const e of [keyStatus,mainStatus])if(e)e.textContent=label;}
function setKey(k){sharedKey=k;if(mainKey)mainKey.value=k;localKey.value=k;keyUI()}
function storeOp(op,value){return new Promise((resolve,reject)=>{if(!window.indexedDB){reject(Error('端末保存非対応'));return;}const req=indexedDB.open('taxi_cockpit_private_credentials_v1',1);req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('credentials'))req.result.createObjectStore('credentials')};req.onerror=()=>reject(Error('端末保存を開けません'));req.onblocked=()=>reject(Error('端末保存が使用中'));req.onsuccess=()=>{const db=req.result;try{const tx=db.transaction('credentials',op==='get'?'readonly':'readwrite'),st=tx.objectStore('credentials');let result;const r=op==='get'?st.get('here'):op==='put'?st.put(value,'here'):st.delete('here');r.onsuccess=()=>{result=r.result};tx.oncomplete=()=>{db.close();resolve(result)};tx.onerror=tx.onabort=()=>{db.close();reject(Error('端末保存処理に失敗'))};}catch(e){db.close();reject(e)}}})}
function queued(op,value){const task=storageQueue.then(()=>storeOp(op,value));storageQueue=task.catch(()=>{});return task}
function busy(v){controls.forEach(e=>e.disabled=v)}
function restore(){const r=revision;return queued('get').then(k=>{if(r!==revision||sharedKey)return;if(typeof k==='string'&&k.trim()){saved=true;setKey(k.trim())}else keyUI()}).catch(()=>{if(r===revision){keyMessage='端末保存を利用できません。一時入力は可能';keyUI()}})}
function edit(e){const k=e.target.value.trim();if(k===sharedKey)return;revision++;saved=false;verified=false;keyMessage='変更は未保存。以前の保存キーは消去または上書きできます';setKey(k);invalidate();status('HEREキーを変更しました。再検索してください。');}
for(const e of [mainKey,localKey])if(e)e.addEventListener('input',edit);
async function saveKey(){const k=sharedKey;if(!k){keyMessage='キーを入力してください';keyUI();return}const r=revision;busy(true);try{await queued('put',k);if(revision===r){saved=true;keyMessage='';keyUI()}}catch(_){keyMessage='保存失敗。一時入力で利用できます';keyUI()}finally{busy(false)}}
async function eraseKey(){revision++;saved=false;verified=false;keyMessage='消去中';setKey('');invalidate();busy(true);try{await queued('delete');keyMessage='保存キーを消去しました'}catch(_){keyMessage='保存キーの消去失敗。サイトデータを確認してください'}finally{busy(false);keyUI()}}
for(const id of ['hw59-save','hw59-main-save'])document.getElementById(id)?.addEventListener('click',saveKey);
for(const id of ['hw59-clear','pgClearHere'])document.getElementById(id)?.addEventListener('click',eraseKey);
setKey(mainKey?.value.trim()||localKey.value.trim()||'');let restoreTask=restore();
window.addEventListener('pagehide',()=>{revision++;sharedKey='';saved=false;verified=false;keyMessage='';setKey('');controller?.abort()});
window.addEventListener('pageshow',e=>{if(e.persisted)restoreTask=restore()});
if(location.hash==='#highway')tab.click();
function apiKey(){return sharedKey}
const connectionLabel=document.getElementById('hw515-connection');
const topConnection=document.getElementById('hw522-top-connection'),traceBody=document.getElementById('hw522-trace-body');
function showConnection(t){connectionLabel.textContent=t;topConnection.textContent=t;}
function newTrace(id){const trace={id,rows:[]};traceBody.textContent='確認中…';return trace;}
function traceAdd(trace,mode,stage,result){if(!trace)return;trace.rows.push({mode,stage,result});if(trace.id!==seq)return;traceBody.replaceChildren(...trace.rows.map(r=>node('div',r.mode+'｜'+r.stage+'｜'+r.result)));}

function proxyOrigin(){try{const raw=window.taxiV046HereProxy?.getUrl?.();if(!raw)return '';const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:'';}catch(_){return '';}}
// Optional tab-session storage, never persisted to localStorage or sent to another origin.
const trustedWorker='https://tokyo-taxi-here.h-zono-jy0.workers.dev';
const tokenField=document.getElementById('hw516-token'),authStatus=document.getElementById('hw516-auth-status');
let highwayToken='',tokenRevision=0,sessionExpiry=0;
const sessionKey='taxi_highway_auth_tab_v1',sessionLifetime=24*60*60*1000,sessionState=document.getElementById('hw522-session-state'),sessionSave=document.getElementById('hw522-session-save');
function validToken(t){return typeof t==='string'&&/^[A-Za-z0-9]{32,128}$/.test(t);}
function sessionLabel(t){sessionState.textContent=t;}
function forgetSession(){sessionExpiry=0;try{sessionStorage.removeItem(sessionKey);return true;}catch(_){return false;}}
function clearAuth(){tokenRevision++;highwayToken='';tokenField.value='';authStatus.textContent='専用認証未確認';}
function restoreSession(){try{const raw=sessionStorage.getItem(sessionKey);if(!raw){sessionLabel('専用キー未保存');return;}const data=JSON.parse(raw);if(!validToken(data?.token)||!Number.isFinite(data.expires)||data.expires<=Date.now()||data.expires>Date.now()+sessionLifetime){forgetSession();sessionLabel('保存期限切れ・無効。再入力してください。');return;}highwayToken=data.token;sessionExpiry=data.expires;tokenField.value=highwayToken;sessionLabel('このタブに保持済み／期限 '+new Date(sessionExpiry).toLocaleString('ja-JP'));authStatus.textContent='保存キー復元／認証未確認';}catch(_){forgetSession();sessionLabel('タブ保存を利用できません。一時入力は可能です。');}}
function expireSession(){if(sessionExpiry&&Date.now()>=sessionExpiry){forgetSession();clearAuth();sessionLabel('保持期限切れ。専用キーを再入力してください。');return true;}return false;}
tokenField.addEventListener('input',()=>{tokenRevision++;const ok=forgetSession();highwayToken=tokenField.value.trim();invalidate();authStatus.textContent='専用認証未確認';sessionLabel(ok?'一時入力／未保存':'以前の保存を削除できません。サイトデータを確認してください。');});
document.getElementById('hw516-auth-clear').onclick=()=>{const ok=forgetSession();clearAuth();invalidate();sessionLabel(ok?'専用キー・タブ保存を消去しました':'タブ保存の消去失敗。サイトデータを確認してください。');};
window.addEventListener('pagehide',()=>{clearAuth();sessionExpiry=0;});
window.addEventListener('pageshow',e=>{if(e.persisted)restoreSession();});
restoreSession();
document.getElementById('hw515-direct').addEventListener('change',()=>invalidate());
sessionSave.onclick=async()=>{const token=highwayToken,revision=tokenRevision;sessionSave.disabled=true;try{if(!validToken(token))throw Error('専用認証キーを入力してください。');await checkWorker();if(tokenRevision!==revision||token!==highwayToken)throw Error('キーが変更されました。');const expires=Date.now()+sessionLifetime;sessionStorage.setItem(sessionKey,JSON.stringify({token,expires}));sessionExpiry=expires;sessionLabel('このタブに保持済み／期限 '+new Date(expires).toLocaleString('ja-JP'));}catch(e){sessionLabel('保存未完了：'+(e.message||'保存失敗'));}finally{sessionSave.disabled=false;}};
async function checkWorker(signal,trace){
 if(expireSession())throw Error('専用キーの保持期限切れ。再入力してください。');
 const proxy=proxyOrigin(),token=highwayToken;
 if(proxy!==trustedWorker)throw Error('登録中継URLが専用Workerと一致しません。専用キーは送信しません。');
 if(!/^[A-Za-z0-9]{32,128}$/.test(token))throw Error('専用認証キー（英数字32〜128文字）を入力してください。');
 const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,8000);signal?.addEventListener('abort',abort,{once:true});
 try{if(signal?.aborted)throw new DOMException('中断','AbortError');const res=await fetch(proxy+'/highway/v1/status',{signal:c.signal,headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
 if(!res.ok){traceAdd(trace,'Worker','認証・状態','HTTP '+res.status);throw Error('専用Worker認証・状態確認 HTTP '+res.status);}
 const j=await res.json();if(j.service!=='taxi-highway-v1'||j.authenticated!==true)throw Error('認証対応Workerを確認できません。');
 if(token!==highwayToken)throw Error('専用キーが変更されました。再確認してください。');
 if(j.enabled===false){traceAdd(trace,'Worker','認証・状態','認証成功／無効');authStatus.textContent='認証成功／高速検索中継は無効';return {proxy,token,enabled:false};}
 if(j.enabled!==true||!['discover','routes','incidents'].every(x=>j.endpoints?.includes(x)))throw Error('Workerの対応機能を確認できません。');
 traceAdd(trace,'Worker','認証・状態','認証成功／有効');authStatus.textContent='認証成功／高速検索中継は有効';return {proxy,token,enabled:true,spanDuration:j.spanDuration===true,surfaceAvoid:j.surfaceAvoid===true,entryVia:j.entryVia===true};
 }catch(e){if(!trace?.rows.some(r=>r.stage==='認証・状態'))traceAdd(trace,'Worker','認証・状態',c.signal.aborted?'時間切れ・中断':'確認失敗');throw e;}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
document.getElementById('hw516-auth-check').onclick=async()=>{authStatus.textContent='専用認証確認中…';try{await checkWorker()}catch(e){authStatus.textContent=e.message||'認証確認失敗';}};
async function chooseConnection(key,signal,trace){
 if(expireSession())throw Error('専用キーの保持期限切れ。再入力または直接接続を選択してください。');
 if(document.getElementById('hw515-direct').checked)return {trace,proxy:'',mode:key?'direct':'none',reason:'直接接続を指定'};
 if(highwayToken){const conn=await checkWorker(signal,trace);if(!conn.enabled)throw Error('認証成功：高速検索中継は無効です。直接接続する場合は設定で選択してください。');return {...conn,trace,mode:'worker'};}
 return {trace,proxy:'',mode:key?'direct':'none',reason:'専用認証キー未入力'};
}
function requestTarget(url,connection){if(connection?.mode!=='worker')return url;
 const paths={'https://router.hereapi.com/v8/routes':'routes','https://discover.search.hereapi.com/v1/discover':'discover','https://data.traffic.hereapi.com/v7/incidents':'incidents'};
 const endpoint=paths[url.origin+url.pathname];if(!endpoint)throw Error('未対応の中継先');const target=new URL(connection.proxy+'/highway/v1/'+endpoint);target.search=url.searchParams.toString();target.searchParams.delete('apiKey');return target;
}
async function fetchJson(url,signal,stage,connection){
 const target=requestTarget(url,connection);const isWorker=connection?.mode==='worker';if(isWorker&&(expireSession()||target.origin!==trustedWorker||connection.token!==highwayToken))throw Error('中継先または認証キーが変更されました。');const mode=isWorker?'Worker':'直接',trace=connection?.trace;let r;
 try{r=await fetch(target,{signal,headers:isWorker?{Authorization:'Bearer '+connection.token}:{},credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:isWorker?'no-referrer':'origin'});}catch(e){traceAdd(trace,mode,stage,signal?.aborted?'中断・時間切れ':'通信失敗');throw e;}

 if(!r.ok){
  traceAdd(trace,mode,stage,'HTTP '+r.status);
  const hint=r.status===401?'APIキー・許可ドメインを確認':r.status===403?'日本の経路検索権限を確認':r.status===429?'利用上限を確認':'リクエスト条件を確認';
  let detail='';try{const j=await r.json();const values=[j.title,j.cause,j.code,j.error_description,j.message,j.error,...(Array.isArray(j.details)?j.details.flatMap(x=>[x?.message,x?.cause,x?.code]):[])];detail=values.filter(x=>typeof x==='string'||typeof x==='number').map(String).join(' / ');const key=url.searchParams.get('apiKey');for(const secret of [key,connection?.token])if(secret){detail=detail.split(secret).join('[非表示]').split(encodeURIComponent(secret)).join('[非表示]')}detail=detail.replace(/(?:apiKey|apikey|token|authorization)\s*[:=]\s*[^\s&,;]+/gi,'[認証情報非表示]').slice(0,360)}catch(_){}
  const e=Error('HERE '+stage+' HTTP '+r.status+'（'+hint+'）'+(detail?'：'+detail:'：詳細応答なし'));e.httpStatus=r.status;throw e;
 }let data;try{data=await r.json();const field=stage==='行き先検索'?'items':stage==='事故・規制'?'results':'routes';if(!Array.isArray(data?.[field]))throw Error('応答形式不明');}catch(e){traceAdd(trace,mode,stage,'HTTP '+r.status+'／応答形式不明');throw Error('HERE '+stage+'：応答形式を確認できません');}traceAdd(trace,mode,stage,'HTTP '+r.status+'／応答取得');return data;
}
// v0.5.28: authenticated, manual nearby incident snapshot; no direct fallback or persistence.
function forecastIncidentRows(raw,now=Date.now()){
 const source=Date.parse(raw?.sourceUpdated||'');
 if(!Array.isArray(raw?.results))throw Error('規制情報の応答形式不明');
 const rows=[],seen=new Set();let unknown=0;
 const txt=x=>typeof x==='string'?x.slice(0,160):typeof x?.value==='string'?x.value.slice(0,160):'';
 for(const [i,r] of raw.results.slice(0,300).entries()){
  const d=r?.incidentDetails;if(!d||typeof d!=='object'){unknown++;continue;}
  const start=Date.parse(d.startTime||''),end=Date.parse(d.endTime||'');
  if(Number.isFinite(start)&&start>now||Number.isFinite(end)&&end<=now)continue;
  const id=d.id||d.originalId||'row'+i;if(seen.has(id))continue;seen.add(id);
  const closed=d.roadClosed===true||d.type==='roadClosure';
  const type=closed?'通行止め配信':({accident:'事故',construction:'工事',congestion:'混雑',roadHazard:'道路障害',weather:'気象',laneRestriction:'車線規制'}[d.type]||'規制・障害情報');
  rows.push({closed,type,place:txt(r.location?.description)||'道路・区間名未取得',detail:txt(d.description)||txt(d.summary)||txt(d.typeDescription)||'詳細未取得',end:Number.isFinite(end)?end:null});
 }
 rows.sort((a,b)=>Number(b.closed)-Number(a.closed));return {source,rows,unknown,truncated:raw.results.length>300};
}
let forecastIncidentBusy=false,forecastIncidentLast=0;
window.taxiForecastIncidentsV0528=async function(p,signal){
 if(!p||!Number.isFinite(p.lat)||!Number.isFinite(p.lon)||p.lat<35.48||p.lat>35.85||p.lon<139.52||p.lon>139.96)throw Error('営業対象範囲のGPSを確認してください。');
 if(signal?.aborted)throw Error('中断しました。');
 if(forecastIncidentBusy||Date.now()-forecastIncidentLast<60000)throw Error('連続取得を制限中です。');
 forecastIncidentBusy=true;forecastIncidentLast=Date.now();
 const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,25000);signal?.addEventListener('abort',abort,{once:true});
 try{
  const conn=await checkWorker(c.signal);if(!conn.enabled)throw Error('高速検索中継が無効です。');
  const dy=3/111,dx=3/(111*Math.cos(p.lat*Math.PI/180));
  const bbox=[p.lon-dx,p.lat-dy,p.lon+dx,p.lat+dy].map(x=>x.toFixed(6)).join(',');
  const u=new URL('https://data.traffic.hereapi.com/v7/incidents');u.search=new URLSearchParams({in:'bbox:'+bbox,locationReferencing:'shape',lang:'ja-JP'});
  const raw=await fetchJson(u,c.signal,'事故・規制',{...conn,mode:'worker'});if(c.signal.aborted)throw Error('中断しました。');
  return forecastIncidentRows(raw);
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);forecastIncidentBusy=false;}
};
// v0.5.25: authenticated forecast-only route estimates; no keys returned or persisted.
let forecastRouteBusy=false,forecastRouteLast=0;
window.taxiForecastRoadV0525=async function(origin,items,signal){
 const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&p.lat>=35.48&&p.lat<=35.85&&p.lon>=139.52&&p.lon<=139.96;
 if(!valid(origin)||!Array.isArray(items)||!items.length||items.length>3||!items.every(valid))throw Error('営業候補の座標を確認してください。');
 if(signal?.aborted)throw Error('中断しました。');
 if(forecastRouteBusy||Date.now()-forecastRouteLast<60000)throw Error('連続取得を制限中です。');
 forecastRouteBusy=true;forecastRouteLast=Date.now();
 try{
  const conn=await checkWorker(signal);if(!conn.enabled||!conn.surfaceAvoid)throw Error('高速検索中継を有効にし、Worker v0.5.19以降を確認してください。');
  const departureTime=new Date().toISOString(),connection={...conn,mode:'worker'};
  const result=[];
  for(const dest of items){
   if(signal?.aborted)break;
   const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,12000);signal?.addEventListener('abort',abort,{once:true});
   try{
    const u=new URL('https://router.hereapi.com/v8/routes');u.search=new URLSearchParams({departureTime,transportMode:'car',origin:origin.lat.toFixed(6)+','+origin.lon.toFixed(6),destination:dest.lat.toFixed(6)+','+dest.lon.toFixed(6),routingMode:'fast',return:'summary,polyline',spans:'streetAttributes,length,names',lang:'ja-JP','avoid[features]':'uTurns,controlledAccessHighway,tollRoad'}).toString();
    const data=await fetchJson(u,c.signal,'営業候補経路',connection),r=parseSurface(data,true);
    result.push(r.state==='ok'?{state:'ok',total:r.total,seconds:r.seconds,hint:r.hint}:{state:'error',message:'一般道経路未確認'});
   }catch(e){result.push({state:'error',message:c.signal.aborted?'中断・時間切れ':e.httpStatus?'HTTP '+e.httpStatus:'取得失敗'});if([401,403,429,503].includes(e.httpStatus))break;}
   finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  return result;
 }finally{forecastRouteBusy=false;}
};
// v0.5.38: explicit test-only route geometry retrieval, existing connection/auth policy.
let simRouteBusy=false,simRouteLast=0;
window.taxiSimRouteV0538=async function(origin,dest,signal){
 const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&p.lat>=35.48&&p.lat<=35.85&&p.lon>=139.52&&p.lon<=139.96;
 const start=window.taxiViewGPS?.scenario();if(!start||!valid(origin)||!valid(dest)||Math.abs(start.lat-origin.lat)>1e-7||Math.abs(start.lon-origin.lon)>1e-7)throw Error('共通テストGPSを確認してください');
 if(signal?.aborted)throw Error('中断');if(simRouteBusy||Date.now()-simRouteLast<15000)throw Error('連続検索を制限中（15秒）');
 simRouteBusy=true;simRouteLast=Date.now();const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,25000);signal?.addEventListener('abort',abort,{once:true});
 try{await restoreTask;if(signal?.aborted)throw Error('中断');const key=apiKey(),conn=await chooseConnection(key,c.signal);if(conn.mode==='none')throw Error('高速検索のHERE接続設定を確認してください');if(conn.mode==='worker'&&!conn.surfaceAvoid)throw Error('一般道回避に対応したWorkerが必要です');
 const u=new URL('https://router.hereapi.com/v8/routes');u.search=new URLSearchParams({departureTime:new Date().toISOString(),transportMode:'car',origin:origin.lat.toFixed(6)+','+origin.lon.toFixed(6),destination:dest.lat.toFixed(6)+','+dest.lon.toFixed(6),routingMode:'fast',return:'summary,polyline',spans:'streetAttributes,length,names',lang:'ja-JP','avoid[features]':'uTurns,controlledAccessHighway,tollRoad',...(key?{apiKey:key}:{})});
 const raw=await fetchJson(u,c.signal,'テスト移動経路',conn);if(c.signal.aborted||!window.taxiViewGPS?.scenario())throw Error('中断');const options=[];
 for(const route of raw.routes){const v=parseSurface({routes:[route]});if(v.state!=='ok')continue;const points=[];let ok=true;for(const sec of route.sections){const pts=decode(sec.polyline),spans=sec.spans;let si=0;for(let i=0;i<pts.length;i++){while(si+1<spans.length&&spans[si+1].offset<=i)si++;const names=spans[si].names||[],road=names.find(n=>n.language==='ja')?.value||'';const p={lat:pts[i].lat,lon:pts[i].lng,road};if(!valid(p)){ok=false;break;}if(i===0&&points.length&&distance({lat:points.at(-1).lat,lng:points.at(-1).lon},pts[i])>20){ok=false;break;}points.push(p);}if(!ok)break;}
 if(ok&&points.length>=2&&points.length<=20000)options.push({points,seconds:v.seconds,total:v.total});}
 options.sort((a,b)=>a.seconds-b.seconds);if(!options.length){const warnings=raw.routes.flatMap(blockingNotices);throw Error(warnings.length?'規制警告付き経路のため再生不可：'+[...new Set(warnings.map(warningLabel))].join('／'):'一般道経路を確認できません（道路属性・座標・規制を確認）');}return {...options[0],connection:conn.mode==='worker'?'Worker':'HERE直接'};
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);simRouteBusy=false;}
};

async function getRoutes(p,d,key,signal,connection,requestedTime=null){
 const base={departureTime:requestedTime||new Date().toISOString(),transportMode:'car',origin:`${p.lat},${p.lng}`,destination:`${d.lat},${d.lng}`,apiKey:key};
 const legacyModes=[{label:'詳細',params:{routingMode:'fast',alternatives:'2',return:'summary,polyline,actions,instructions,turnByTurnActions',spans:'streetAttributes,length,names,routeNumbers',lang:'ja-JP','avoid[features]':'uTurns'}},{label:'通常',params:{routingMode:'fast',alternatives:'2',return:'summary,polyline,actions,instructions',spans:'streetAttributes,length',lang:'ja-JP','avoid[features]':'uTurns'}},{label:'簡易',params:{alternatives:'2',return:'summary,polyline',spans:'streetAttributes,length'}},{label:'基本診断',params:{return:'summary'}}];
 const timed=connection?.mode==='direct'||connection?.spanDuration===true;
 const modes=timed?[...legacyModes.slice(0,2).map(m=>({...m,timeSpans:true,params:{...m.params,spans:m.params.spans+',duration'}})),...legacyModes]:legacyModes;
 let errors=[];
 for(const m of modes){const u=new URL('https://router.hereapi.com/v8/routes');u.search=new URLSearchParams({...base,...m.params});try{const data=await fetchJson(u,signal,'経路検索・'+m.label,connection);return {data,mode:m.label,errors,timeSpans:!!m.timeSpans,departureTime:base.departureTime}}catch(e){if(e.httpStatus!==400)throw e;errors.push(e.message);if(signal.aborted)throw e;status('HTTP 400：'+m.label+'条件で失敗。条件を減らして診断中…',true)}}
 throw Error(errors.join(' ｜ '));
}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function decode(s){let i=0;function u(){let n=0,b,shift=0;do{if(i>=s.length||shift>45)throw Error('polyline形式異常');b=alphabet.indexOf(s[i++]);if(b<0)throw Error('polyline形式異常');n+=(b&31)*2**shift;shift+=5}while(b&32);return n}function signed(){const n=u();return n%2?-(n+1)/2:n/2}if(u()!==1)throw Error('polylineバージョン不明');const h=u(),scale=10**(h&15),dim=(h>>4)&7;let a=0,b=0;const out=[];while(i<s.length){a+=signed();b+=signed();if(dim)signed();out.push({lat:a/scale,lng:b/scale})}return out}
function distance(a,b){const rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlon=(b.lng-a.lng)*rad;return 12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlon/2)**2)))}
function norm(s){return String(s||'').normalize('NFKC').replace(/出入口|入口|出口|IC|インターチェンジ/gi,'').replace(/ケ/g,'ヶ').trim()}
const master=window.TAXI_HIGHWAY_MASTER_V0520||window.TAXI_HIGHWAY_MASTER_V0510||[], observed=window.TAXI_HIGHWAY_OBSERVED_V0510||[], officialMap=new Map(master.map(x=>[x.name,x]));
// v0.5.41: direction-specific published POI coordinates, NOT surveyed ramp split points.
const nearEntryPoints=[
 {name:'新宿',direction:'上り',road:'4',lat:35.684116,lng:139.691170,source:'https://www.navitime.co.jp/poi?spot=02007-IC800086712'},
 {name:'代々木',direction:'上り',road:'4',lat:35.679812,lng:139.694783,source:'https://www.navitime.co.jp/poi?spot=02007-IC800086512'},
 {name:'外苑',direction:'上り',road:'4',lat:35.680145,lng:139.716906,source:'https://www.navitime.co.jp/poi?spot=02007-IC800086412'}
];
// Match the first actual ramp geometry, not the requested waypoint or nearby mainline.
function namedRampPoint(pts,split,mainOffset,road){
 if(!road||!Number.isInteger(split)||!Number.isInteger(mainOffset)||mainOffset<=split||!pts[split]||!pts[mainOffset])return null;
 let j=mainOffset+1;while(j<pts.length&&distance(pts[mainOffset],pts[j])<100)j++;
 if(!pts[j]||distance(pts[mainOffset],pts[j])>400)return null;
 const candidates=nearEntryPoints.filter(x=>x.road===road&&officialMap.get(x.name)?.entry.includes(x.direction)).map(x=>{
  let m=Infinity;for(let k=split;k<mainOffset;k++)m=Math.min(m,pointSegment(x,pts[k],pts[k+1]));
  return {x,m};
 }).filter(x=>x.m<=45).sort((a,b)=>a.m-b.m);
 if(candidates.length!==1)return null;
 const x=candidates[0].x;
 // Only the 4号上り POIs are currently supported; require an easterly mainline trend.
 return x.road==='4'&&x.direction==='上り'&&pts[j].lng-pts[mainOffset].lng>0.00025?x:null;
}
function allowed(name,kind){const m=officialMap.get(name);return !m||m[kind==='in'?'entry':'exit'].length>0;}
// v0.5.23: direction is evidence-based, never inferred from the list of two allowed directions.
const directionAnchors=window.TAXI_HIGHWAY_DIRECTION_ANCHORS_V0520||[];
function matchDirectedAnchor(pts,splitPoint,mainOffset,kind,mainRoad=null){
 if(!pts[mainOffset])return null;
 const p=pts[mainOffset],step=kind==='in'?1:-1;let j=mainOffset+step;
 while(j>=0&&j<pts.length&&distance(p,pts[j])<120)j+=step;
 if(!pts[j]||distance(p,pts[j])>350)return null;
 const pair=kind==='in'?[p,pts[j]]:[pts[j],p];
 const hits=directionAnchors.filter(x=>x.kind===kind&&allowed(x.name,kind)&&(!x.route||x.route===mainRoad)&&distance(splitPoint,x.split)<80&&distance(pair[0],x.pair[0])<65&&distance(pair[1],x.pair[1])<65&&distance(pair[0],x.pair[1])>85&&distance(pair[1],x.pair[0])>85);
 return hits.length===1?hits[0]:null;
}
function namedDirection(txt,name,kind){
 const token=name+(kind==='in'?'入口':'出口');
 const parts=String(txt).normalize('NFKC').split(/[。\n]/);
 const dirs=['内回り','外回り','上り','下り','東行き','西行き','北行き','南行き'];
 const hits=dirs.filter(d=>parts.some(t=>t.includes(token+'('+d+')')||t.includes(token+' '+d)||t.includes(d+' '+token)));
 return hits.length===1?hits[0]:null;
}
function annotate(name,kind,note,actualDirection=null,evidence='未確認',strongName=false){
 const m=officialMap.get(name);if(!m)return {name,note:note+'／公式情報未照合・方向未判定',direction:null,directionEvidence:'未確認'};
 const role=kind==='in'?'entry':'exit',dirs=m[role];
 if(!dirs.length)return {name:'名称未確認',note:'公式DBで当該入口・出口なし／閉鎖',direction:null,directionEvidence:'不一致'};
 if(actualDirection&&!dirs.includes(actualDirection))return {name:'名称未確認',note:'経路方向と公式DBが不一致・候補除外',direction:null,directionEvidence:'不一致'};
 if(!actualDirection&&strongName&&dirs.length===1){actualDirection=dirs[0];evidence='公式の単一方向（名称照合）';}
 const numberMap=m.numbers?.[role]||{},number=actualDirection?numberMap[actualDirection]:null;
 const numberNote=number?'・番号 '+number:Object.keys(numberMap).length?'・公式番号候補 '+Object.entries(numberMap).map(([d,n])=>n+'('+d+')').join('／'):'';
 return {name,direction:actualDirection,directionEvidence:actualDirection?evidence:'未確認',number:number||null,note:m.route+' '+m.line+'・'+(actualDirection?actualDirection+'（'+evidence+'）':'方向未判定／利用可能 '+dirs.join('・'))+numberNote+(kind==='in'&&m.etcOnly?'・ETC専用':'')+'／'+note};
}
// v0.5.41: identify mainline by HERE road number and name, not destination signs.
function mainAttributes(s){return Array.isArray(s?.streetAttributes)?s.streetAttributes:Array.isArray(s?.attributes)?s.attributes:[];}
function mainSpanRoad(s){
 if(!mainAttributes(s).some(a=>a==='motorway'||a==='controlledAccessHighway')||mainAttributes(s).includes('ramp'))return null;
 const ns=(s.names||[]).map(n=>String(n.value||'').normalize('NFKC')).join(' ');
 const codes=[...new Set((s.routeNumbers||[]).map(n=>String(n.value||'').normalize('NFKC').toUpperCase()).filter(n=>/^(C1|C2|B|[1-9][0-9]?|S1)$/.test(n)))];
 if(codes.length!==1)return null;const c=codes[0];
 if(c==='C1'||c==='C2'||c==='B')return c;
 if(c==='1')return /羽田線/.test(ns)?'1羽田':/上野線/.test(ns)?'1上野':null;
 if(c==='6')return /向島線/.test(ns)?'6向島':/三郷線/.test(ns)?'6三郷':null;
 return /首都高速|Metropolitan Expressway|Shuto Expressway/i.test(ns)?c:null;
}
function masterRoad(m){if(!m)return null;return m.route==='1'?(/羽田/.test(m.line)?'1羽田':/上野/.test(m.line)?'1上野':null):m.route==='6'?(/向島/.test(m.line)?'6向島':/三郷/.test(m.line)?'6三郷':null):m.route;}
function candidate(section,spans,pts,index,kind,boundary=index,mainOffset=null,exitActionOffset=null,roadHint=null){
 const sp=spans[index],end=spans[index+1]?.offset??pts.length-1,offset=kind==='in'?sp.offset:end;
 const split=spans[boundary]?.offset??offset,point=pts[offset],splitPoint=pts[split];if(!point||!splitPoint)return {name:'名称未確認',note:'高速区間境界'};
 const actions=section.actions?.length?section.actions:(section.turnByTurnActions||[]);
 const relevant=actions.filter(a=>Number.isInteger(a.offset)&&(Math.abs(a.offset-split)<=3||(kind==='out'&&exitActionOffset!==null&&Math.abs(a.offset-exitActionOffset)<=3))&&(kind==='in'?a.action==='ramp':a.action==='exit'));
 const txt=relevant.map(a=>a.instruction||'').join(' ');
 const names=[...new Set([...master.map(x=>x.name),...db.map(x=>norm(x.name))])].filter(n=>n.length>=2).sort((a,b)=>b.length-a.length);
 const token=kind==='in'?'入口':'出口';
 const matched=names.filter(n=>txt.includes(n+token));
 const distinct=matched.filter(n=>!matched.some(other=>other!==n&&other.endsWith(n)));
 if(distinct.length>1)return {name:'名称未確認',note:'案内中に複数の出入口名・照合保留',direction:null,directionEvidence:'未確認'};
 const explicit=distinct[0];
 // Only the entry maneuver explicitly naming the road can constrain the entry DB.
 const roads=kind==='in'?[...new Set(relevant.map(a=>instructionRoad(a.instruction)).filter(Boolean))]:[];
 const enteredRoad=roads.length===1?roads[0]:null;
 const mainSpan=spans.find(s=>s.offset===mainOffset);
 const mainRoad=roadHint||mainSpanRoad(mainSpan);
 const roadMatches=n=>{const m=officialMap.get(n),r=masterRoad(m);return (!enteredRoad||!r||r===enteredRoad)&&(!mainRoad||!r||r===mainRoad);};
 const anchor=matchDirectedAnchor(pts,splitPoint,mainOffset,kind,mainRoad);
 if(explicit){
  if(!allowed(explicit,kind)||!roadMatches(explicit))return {name:'名称未確認',note:'HERE案内名と公式の利用可否が不一致（'+explicit+'）',direction:null,directionEvidence:'不一致'};
  const signDirection=namedDirection(txt,explicit,kind);
  if(anchor&&(anchor.name!==explicit||(signDirection&&signDirection!==anchor.direction)))return {name:'名称未確認',note:'案内名・方向と経路座標が不一致',direction:null,directionEvidence:'不一致'};
  return annotate(explicit,kind,'HERE案内名',anchor?.direction||signDirection,anchor?'経路座標・進行順照合（試験）':signDirection?'HERE名称付方向':'未確認',true);
 }
 if(anchor&&!roadMatches(anchor.name))return {name:'名称未確認',note:'入口の経路路線と公式DBが不一致',direction:null,directionEvidence:'不一致'};
 if(anchor)return annotate(anchor.name,kind,'既往HERE経路照合（試験）',anchor.direction,'経路座標・進行順照合（試験）',true);
 if(kind==='in'){const n=namedRampPoint(pts,split,mainOffset,mainRoad);if(n&&roadMatches(n.name))return annotate(n.name,kind,'方向別入口地点と実経路ランプ照合（試験）',n.direction,'入口POI・本線進行順照合（試験）',true);}
 const close=db.filter(x=>officialMap.has(norm(x.name))&&allowed(norm(x.name),kind)&&roadMatches(norm(x.name))&&(kind==='in'?!/出口$/.test(x.name):!/入口$/.test(x.name))).map(x=>({...x,d:Math.min(distance(point,x),distance(splitPoint,x))})).filter(x=>x.d<=400).sort((a,b)=>a.d-b.d);
 const hit=close[0];if(!hit||close.some(x=>norm(x.name)!==norm(hit.name)&&x.d-hit.d<80))return {name:'名称未確認',note:'高速区間境界・標識確認'};
 return annotate(norm(hit.name),kind,'旧DB位置推定・ランプ位置未検証');
}
const dbInfo=node('div',`DB v0.5.41：公式方向 ${master.length}名称（廃止・閉鎖含む）／公式番号 ${master.filter(x=>x.numbers).length}名称／旧位置 ${db.length}地点／経路方向照合 ${directionAnchors.length}ランプ（経路観測・試験）。単一方向は公式名称照合。未判定は明示。未検証座標・候補は実車利用不可。`,'status');$('settings').append(dbInfo,node('div','v0.5.41：周辺入口の経由指定は直接接続または対応Workerのみ。既存の出入口・JCT判定を維持。JCTはHERE本線属性・路線番号の連続と案内を照合した参考候補。すべてのJCT・方向・車線・現在の通行可否は未確認。標識・NAVITIME・首都高公式を優先。','status'));
// Junction review: names are reference hints, not a turn-permission graph.
const junctionPairs=new Map([
 ['C1|1羽田',['浜崎橋JCT']],['C1|3',['谷町JCT']],['C1|4',['三宅坂JCT']],['C1|5',['竹橋JCT']],
 ['1羽田|11',['芝浦JCT']],['11|B',['有明JCT']],['1羽田|B',['大井JCT','昭和島JCT']],
 ['3|C2',['大橋JCT']],['4|C2',['西新宿JCT']],['C2|B',['大井JCT','葛西JCT']]
]);
function pairCandidates(a,b){return junctionPairs.get(a+'|'+b)||junctionPairs.get(b+'|'+a)||[];}
function instructionRoad(text){
 const t=String(text||'').normalize('NFKC');
 // Only the road being entered, not sign destinations after に向かいます.
 const hit=t.match(/(?:^|\s)(C1|C2|B|[1-9][0-9]?|S1)\s*\(首都高速(?:高速)?([^)]*)\)\s*に入/);
 if(!hit&&/(?:^|\s)C2\s*\(山手トンネル\)\s*に入/.test(t))return 'C2';
 if(!hit)return null;
 const n=hit[1],name=hit[2];
 if(n==='1')return /羽田線/.test(name)?'1羽田':/上野線/.test(name)?'1上野':null;
 if(n==='6')return /向島線/.test(name)?'6向島':/三郷線/.test(name)?'6三郷':null;
 return n;
}
function roadLabel(r){return ({'C1':'C1 都心環状線','C2':'C2 中央環状線','B':'B 湾岸線','1羽田':'1号羽田線','1上野':'1号上野線','6向島':'6号向島線','6三郷':'6号三郷線','11':'11号台場線','3':'3号渋谷線','4':'4号新宿線','5':'5号池袋線'})[r]||r+'号線';}
function routeConnections(route){
 const legs=[],junctions=[];let incomplete=false;
 for(const sec of route.sections||[]){
  const spans=sec.spans||[],pts=sec.polyline?decode(sec.polyline):[],actions=sec.actions?.length?sec.actions:(sec.turnByTurnActions||[]);
  let leg=[],prev=null;
  const flush=()=>{if(leg.length)legs.push(leg);leg=[];prev=null;};
  for(const sp of spans){
   if(!(sp.length>0))continue;const at=mainAttributes(sp),main=at.some(x=>x==='motorway'||x==='controlledAccessHighway');
   if(at.includes('ramp'))continue;
   if(!main){flush();continue;}
   const road=mainSpanRoad(sp);if(!road){incomplete=true;flush();continue;}
   if(!prev){leg.push(road);prev={road,sp};continue;}
   if(prev.road===road){prev.sp=sp;continue;}
   const from=prev.road,to=road;let names=pairCandidates(from,to).slice(),evidence='HERE本線属性・路線番号の連続（試験）';
   const pt=pts[sp.offset];
   // This observed merge is the Oi-side C2→B transition in the supplied replay, not a universal JCT coordinate.
   if(from==='C2'&&to==='B'&&pt&&distance(pt,{lat:35.598131,lng:139.755431})<=200){names=['大井JCT'];evidence+='・既往経路合流座標照合（試験）';}
   const agrees=actions.some(a=>Number.isInteger(a.offset)&&a.offset>=prev.sp.offset&&a.offset<=sp.offset+3&&instructionRoad(a.instruction)===to);
   if(agrees)evidence+='・HERE案内一致';
   junctions.push({from,to,names,evidence});leg.push(to);prev={road,sp};
  }flush();
 }
 // Older/simple responses may lack routeNumbers. Retain only explicitly labelled guide hints,
 // separately from the mainline evidence; never promote them to a confirmed connection.
 const guideOnly=[];
 if(!legs.length){for(const sec of route.sections||[]){const spans=sec.spans||[],actions=sec.actions?.length?sec.actions:(sec.turnByTurnActions||[]);let group=[];const flush=()=>{if(group.length){const a=group[0].offset,b=spans[spans.indexOf(group.at(-1))+1]?.offset??Infinity;const roads=[];for(const act of actions){if(!Number.isInteger(act.offset)||act.offset<a-3||act.offset>=b)continue;const r=instructionRoad(act.instruction);if(r&&roads.at(-1)!==r)roads.push(r);}if(roads.length&&group.some(sp=>mainAttributes(sp).some(v=>v==='motorway'||v==='controlledAccessHighway')))guideOnly.push(roads);group=[];}};for(const sp of spans){if(mainAttributes(sp).some(v=>v==='motorway'||v==='controlledAccessHighway'||v==='ramp'))group.push(sp);else flush();}flush();}}
 return {legs,junctions,incomplete,verified:false,guideOnly};
}
function connectionText(c){if(!c?.legs.length)return '路線接続：本線属性・路線番号不足／未確認'+(c?.guideOnly?.length?' ／ HERE案内のみ（接続未確認）：'+c.guideOnly.map(g=>g.map(roadLabel).join(' → ')).join(' ／ '):'');return '取得本線（試験）：'+c.legs.map(g=>g.map(roadLabel).join(' → ')).join(' ／ 高速属性の途切れ（接続未確認） ／ ')+(c.incomplete?' ／ 一部未判定':'');}
function junctionText(c){return c?.junctions?.length?c.junctions.map(j=>roadLabel(j.from)+' → '+roadLabel(j.to)+'：'+(j.names.length?j.names.join('／')+'（候補）':'JCT名未判定')+' ['+j.evidence+']').join(' ｜ '):'JCT切替情報なし・未確認';}
const geometry=new WeakMap();
function parseRoute(route){let total=0,seconds=0,baseSeconds=0,baseKnown=true,first=null,last=null;const shapes=[],timeParts=[];let entryIndex=-1,exitIndex=-1;const bad=(route.notices||[]).some(n=>n.severity==='critical'||/^violated/i.test(n.code||''));if(bad)return null;for(const sec of route.sections||[]){if((sec.notices||[]).some(n=>n.severity==='critical'||/^violated/i.test(n.code||'')))return null;const len=sec.summary?.length,dur=sec.summary?.duration;if(!Number.isFinite(len)||!Number.isFinite(dur))return null;const spans=sec.spans||[];if(!spans.length||!sec.polyline)return null;const pts=decode(sec.polyline);shapes.push(pts);if(Number.isFinite(sec.summary.baseDuration))baseSeconds+=sec.summary.baseDuration;else baseKnown=false;const attrs=s=>Array.isArray(s.streetAttributes)?s.streetAttributes:(Array.isArray(s.attributes)?s.attributes:[]),isHigh=s=>attrs(s).some(a=>a==='motorway'||a==='controlledAccessHighway')||(Array.isArray(s.accessAttributes)&&s.accessAttributes.includes('tollRoad')&&(s.names||[]).some(n=>/首都高|首都高速|Shuto Expressway|Metropolitan Expressway/i.test(n.value||''))),isRamp=s=>attrs(s).includes('ramp');let cum=0;const before=[];for(const sp of spans){if(!Number.isFinite(sp.length)||sp.length<0||!Number.isInteger(sp.offset)||sp.offset<0||sp.offset>=pts.length)return null;before.push(cum);cum+=sp.length}if(Math.abs(cum-len)>Math.max(100,len*.03))return null;const spanStart=timeParts.length;for(const sp of spans)timeParts.push({m:sp.length,seconds:sp.duration,high:isHigh(sp)||isRamp(sp)});let a=spans.findIndex(isHigh),b=spans.findLastIndex?spans.findLastIndex(isHigh):(()=>{for(let j=spans.length-1;j>=0;j--)if(isHigh(spans[j]))return j;return -1})();if(a>=0){const firstHigh=a;while(a>0&&isRamp(spans[a-1]))a--;const exitSplit=Math.min(b+1,spans.length-1);let lastMain=b;while(lastMain>=firstHigh&&isRamp(spans[lastMain]))lastMain--;const exitActionOffset=lastMain>=firstHigh?spans[Math.min(lastMain+1,spans.length-1)].offset:null;const exitRoad=lastMain>=firstHigh?mainSpanRoad(spans[lastMain]):null;while(b<spans.length-1&&isRamp(spans[b+1]))b++;if(!first)entryIndex=spanStart+a;exitIndex=spanStart+b;if(!first)first={...candidate(sec,spans,pts,a,'in',a,spans[firstHigh].offset),m:total+before[a],already:a===0&&total===0,avoidPoint:a<firstHigh?rampPoint(pts,spans[a].offset,spans[firstHigh].offset):null};last={...(isHigh(spans[b])?{name:'名称未確認',note:'高速上到着または出口不明'}:candidate(sec,spans,pts,b,'out',exitSplit,spans[exitSplit].offset,exitActionOffset,exitRoad)),at:total+before[b]+spans[b].length,avoidPoint:!isHigh(spans[b])&&isRamp(spans[exitSplit])?rampPoint(pts,spans[exitSplit].offset,spans[b+1]?.offset??pts.length-1):null}}total+=len;seconds+=dur}if(!first||!last)return null;if(first.already)first={name:'高速上／入口なし',m:0,note:'経路開始時点で高速区間'};const result={entry:first,exit:{name:last.name,m:Math.max(0,total-last.at),note:last.note,direction:last.direction??null,directionEvidence:last.directionEvidence??'未確認',number:last.number??null,avoidPoint:last.avoidPoint},total,seconds,baseSeconds:baseKnown?baseSeconds:null,trafficDelta:baseKnown?seconds-baseSeconds:null};result.breakdown=splitTimes(timeParts,entryIndex,exitIndex,seconds);result.connections=routeConnections(route);geometry.set(result,shapes);return result}
// Durations are provider values, never apportioned by distance. Middle may include surface roads.
function splitTimes(parts,entry,exit,totalSeconds){
 if(entry<0||exit<entry||exit>=parts.length)return null;
 const groups=[parts.slice(0,entry),parts.slice(entry,exit+1),parts.slice(exit+1)];
 const segments=groups.map(g=>({m:g.reduce((n,x)=>n+x.m,0),seconds:g.every(x=>Number.isFinite(x.seconds)&&x.seconds>=0)?g.reduce((n,x)=>n+x.seconds,0):null}));
 const known=segments.every(x=>x.seconds!==null),sum=known?segments.reduce((n,x)=>n+x.seconds,0):null;
 const delta=known?totalSeconds-sum:null;
 return {segments,complete:known,delta,mixed:groups[1].some(x=>!x.high),consistent:known&&Math.abs(delta)<=Math.max(3,parts.length)};
}
// v0.5.23: use the actual HERE ramp shape, not unverified old DB coordinates.
function rampPoint(pts,start,end){
 if(!Number.isInteger(start)||!Number.isInteger(end)||end<=start||!pts[start]||!pts[end])return null;
 let len=0;const lengths=[];for(let j=start;j<end;j++){const d=distance(pts[j],pts[j+1]);lengths.push(d);len+=d;}
 if(len<45)return null;let left=len/2;for(let j=start;j<end;j++){const d=lengths[j-start];if(d>0&&left<=d){const t=left/d;return {lat:pts[j].lat+(pts[j+1].lat-pts[j].lat)*t,lng:pts[j].lng+(pts[j+1].lng-pts[j].lng)*t}}left-=d;}return null;
}
function avoidBox(point,p,d){
 if(!point||distance(point,p)<120||distance(point,d)<120)return null;
 const dy=45/111320,dx=dy/Math.cos(point.lat*Math.PI/180);
 return 'bbox:'+ [point.lng-dx,point.lat-dy,point.lng+dx,point.lat+dy].map(x=>x.toFixed(6)).join(',');
}
function usableName(x){return x&&x.name!=='名称未確認'&&x.name!=='高速上／入口なし'}
function sameCandidate(a,b){return a.name===b.name&&(!a.direction||!b.direction||a.direction===b.direction)}
function uniqueCandidates(routes,field){const out=[];for(const r of routes){const x=r[field];if(usableName(x)&&!out.some(y=>sameCandidate(x,y)))out.push(x)}return out}
function newCandidate(routes,r,field){return usableName(r[field])&&!routes.some(x=>usableName(x[field])&&sameCandidate(x[field],r[field]))}
function packRoutes(routes){return routes.map(r=>({notices:r.notices,sections:(r.sections||[]).map(sec=>({summary:sec.summary,polyline:sec.polyline,spans:sec.spans,actions:sec.actions,turnByTurnActions:sec.turnByTurnActions,notices:sec.notices}))}))}
// v0.5.41: find nearby official entry NAMES independently of returned routes.
// Direction-specific POIs/observed anchors are query hints; old representative points are display only.
function nearbyEntries(p){
 const byName=new Map();
 function add(x,kind){if(!validPoint(x)||!officialMap.get(x.name)?.entry.length)return;
  if(x.direction&&!officialMap.get(x.name).entry.includes(x.direction))return;
  const m=distance(p,x);if(m>5000)return;const row={...x,m,kind};
  const key=x.name+'|'+(x.direction||'');const prev=byName.get(key);
  if(!prev||kind==='HERE観測入口'&&prev.kind!=='HERE観測入口'||kind===prev.kind&&m<prev.m)byName.set(key,row);
 }
 for(const x of nearEntryPoints)add(x,'方向別入口地点');
 for(const x of directionAnchors)if(x.kind==='in'&&x.split&&x.direction)add({name:x.name,direction:x.direction,road:masterRoad(officialMap.get(x.name)),lat:x.split.lat,lng:x.split.lng},'HERE観測入口');
 for(const x of db){const name=norm(x.name),m=officialMap.get(name);if(m?.entry.length)add({name,lat:x.lat,lng:x.lng,direction:null,road:masterRoad(m)},'代表位置');}
 const rows=[...byName.values()],named=new Set(rows.filter(x=>x.direction).map(x=>x.name));
 return rows.filter(x=>x.direction||!named.has(x.name)).sort((a,b)=>a.m-b.m);
}
function entryMatchesHint(route,target){
 // Require first actual entrance and route evidence, never assign its name from the via alone.
 if(!route||route.entry.name!==target.name||route.entry.direction!==target.direction)return false;
 if(route.connections?.legs?.[0]?.[0]!==target.road)return false;
 return /HERE案内名|既往HERE経路照合|方向別入口地点/.test(route.entry.note||'');
}
function nearRouteFor(routes,x){return routes.find(r=>r.entry.name===x.name&&(!x.direction||r.entry.direction===x.direction));}
// Straight-line detour is only a screening/ranking heuristic, never a routing or access guarantee.
function viaExcess(p,d,x){return Math.max(0,distance(p,x)+distance(x,d)-distance(p,d));}
function nearTargets(list,routes,p=null,d=null){
 if(routes.some(r=>r.entry.name==='高速上／入口なし'))return [];
 const valid=list.filter(x=>x.kind!=='代表位置'&&x.direction&&x.road&&!nearRouteFor(routes,x)&&x.m>=100);
 if(!validPoint(p)||!validPoint(d))return valid.slice(0,3);
 // If a highway route already exists, avoid spending the optional budget on large reverse detours.
 // With no usable route, keep searching; no hard direction-based rejection.
 const limit=Math.max(3000,distance(p,d)*.25);
 return valid.map(x=>({x,excess:viaExcess(p,d,x)})).filter(v=>!routes.length||v.excess<=limit)
  .sort((a,b)=>(a.x.m+a.excess)-(b.x.m+b.excess)).slice(0,3).map(v=>v.x);
}
// Efficiency filter, not a safety filter. Retain the fastest accepted route even if all routes are slow.
function inefficientRoutes(routes){
 if(!routes.length)return [];
 const best=Math.min(...routes.map(r=>r.seconds));
 return routes.filter(r=>r.seconds-best>Math.max(600,best*.5));
}
function pruneDetours(routes,log){
 const excluded=inefficientRoutes(routes);
 for(const r of excluded){log.push({...r,reason:'総所要時間が取得最短より10分かつ50%超長い（効率比較・推奨外）'});routes.splice(routes.indexOf(r),1);}
 return excluded;
}
function drawNearby(list,routes,log=[],message=''){
 const panel=document.getElementById('hw540-near-panel'),el=document.getElementById('hw540-near-results');el.replaceChildren();
 if(message)el.append(node('div',message,'status'));
 if(!list.length){el.append(node('small','5km以内の登録入口候補なし、または位置未取得。'));return;}
 for(const x of list.slice(0,10)){
  const hit=nearRouteFor(routes,x),l=log.find(v=>v.name===x.name&&(!v.direction||v.direction===x.direction)),m=officialMap.get(x.name);
  const row=node('div','','status');row.style.cssText='padding:5px 0;border-bottom:1px solid #40576a';
  row.append(node('strong',x.name+'入口'+(x.direction?'（'+x.direction+'）':'（公式：'+m.entry.join('・')+'）')+' ／ '+(x.m/1000).toFixed(1)+'km（直線目安）'));
  row.append(node('div',hit?'取得経路あり：入口まで '+(hit.entry.m/1000).toFixed(1)+'km・総時間 '+fmtTime(hit.seconds)+' ／ '+hit.exit.name:l?l.result:x.kind==='代表位置'?'入口座標未確認・近傍参考のみ':'未検索・走行候補外'));
  el.append(row);
 }
 // Surface new failures and important untested candidates, not just returned routes.
 if(log.length||!routes.length)panel.open=true;
}
async function searchNearEntries(routes,p,d,key,signal,outcome,connection,notify){
 const list=nearbyEntries(p),log=[];let calls=0;
 const enabled=document.getElementById('hw540-near-enable').checked;
 const support=connection.mode==='direct'||connection.entryVia===true;
 const message=!enabled?'周辺入口の追加検索OFF':!support?'旧Worker：一覧のみ。経由指定は直接接続または対応Workerが必要。':'周辺入口：最大3件の経由指定。名称・方向・本線を照合。';
 const targets=enabled&&support?nearTargets(list,routes,p,d):[];
 if(enabled&&support&&routes.length){const limit=Math.max(3000,distance(p,d)*.25);for(const x of list)if(x.direction&&x.road&&!nearRouteFor(routes,x)&&viaExcess(p,d,x)>limit)log.push({name:x.name,direction:x.direction,result:'目的地に対する直線迂回が大きい・追加検索見送り（参考）'});}
 drawNearby(list,routes,log,message);
 for(const x of targets){
  if(signal.aborted)break;
  notify(x.name+'入口の経由経路を追加検索中…');
  const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,8000);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
  try{
   const u=new URL('https://router.hereapi.com/v8/routes');u.search=new URLSearchParams({departureTime:outcome.departureTime,transportMode:'car',origin:`${p.lat},${p.lng}`,destination:`${d.lat},${d.lng}`,via:`${x.lat.toFixed(6)},${x.lng.toFixed(6)}!passThrough=true`,apiKey:key,routingMode:'fast',return:'summary,polyline,actions,instructions,turnByTurnActions',spans:'streetAttributes,length,names,routeNumbers'+(outcome.timeSpans?',duration':''),lang:'ja-JP','avoid[features]':'uTurns'});calls++;
   const raw=await fetchJson(u,c.signal,'周辺入口・'+x.name,connection);const parsed=[];for(const r of raw.routes||[]){try{const a=parseRoute(r);if(entryMatchesHint(a,x))parsed.push(a);}catch(_){}}
   parsed.sort((a,b)=>a.seconds-b.seconds);const best=parsed[0];
   if(best){best.extra='周辺入口指定（試験）';routes.push(best);routes.sort((a,b)=>a.seconds-b.seconds);}
   const warnings=(raw.routes||[]).flatMap(blockingNotices);
   log.push({name:x.name,direction:x.direction,result:best?'指定入口・方向照合成功':warnings.length?'採用なし：'+[...new Set(warnings.map(warningLabel))].join('／'):'指定入口・方向の一致を確認できず（走行候補外）',routes:packRoutes(raw.routes||[])});
  }catch(e){log.push({name:x.name,direction:x.direction,result:c.signal.aborted?'追加検索中断・時間切れ':'追加検索失敗（候補外）：'+(e.message||'通信エラー')});if([401,403,429].includes(e.httpStatus))break;}
  finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
 }
 if(!signal.aborted)drawNearby(list,routes,log,message);
 return {calls,log,list,message};
}
async function supplement(routes,p,d,key,signal,mode,notify,connection,timeSpans=false,departureTime=null){
 const log=[];let calls=0;
 if(mode==='基本診断')return {routes,log,calls};
 for(const field of ['entry','exit']){
  if(signal.aborted)break;
  if(field==='entry'&&routes[0]?.entry.name==='高速上／入口なし')continue;
  if(uniqueCandidates(routes,field).length>=2)continue;
  const base=routes.find(r=>usableName(r[field])&&avoidBox(r[field].avoidPoint,p,d))||routes.find(r=>avoidBox(r[field]?.avoidPoint,p,d));
  const area=avoidBox(base?.[field]?.avoidPoint,p,d);
  if(!area){log.push({field,result:'回避対象ランプの座標不足'});continue;}
  const label=field==='entry'?'入口':'出口';notify(label+'の別候補を追加検索中…');
  const u=new URL('https://router.hereapi.com/v8/routes');
  const params={departureTime:departureTime||new Date().toISOString(),transportMode:'car',origin:`${p.lat},${p.lng}`,destination:`${d.lat},${d.lng}`,apiKey:key,routingMode:'fast',alternatives:'1',return:'summary,polyline,actions,instructions',spans:'streetAttributes,length',lang:'ja-JP','avoid[features]':'uTurns','avoid[areas]':area};
  if(timeSpans)params.spans+=',duration';
  if(mode==='簡易'){delete params['avoid[features]'];delete params.lang;params.return='summary,polyline';}
  u.search=new URLSearchParams(params);calls++;
  // Preserve successful base results when optional requests fail or timeout.
  try{
   const raw=await fetchJson(u,signal,label+'追加検索',connection);
   const parsed=(raw.routes||[]).map(parseRoute).filter(Boolean).sort((a,b)=>a.seconds-b.seconds);
   const accepted=parsed.filter(r=>newCandidate(routes,r,field)&&r[field].avoidPoint&&distance(r[field].avoidPoint,base[field].avoidPoint)>100);
   for(const r of accepted){if(!newCandidate(routes,r,field))continue;r.extra=label+'追加検索';routes.push(r);}
   routes.sort((a,b)=>a.seconds-b.seconds);
   log.push({field,avoidArea:area,result:accepted.length?'別候補取得':'異なる出入口・方向の高速候補なし',routes:packRoutes(raw.routes||[])});
  }catch(e){log.push({field,avoidArea:area,result:signal.aborted?'中断・時間切れ':e.message||'追加検索失敗'});if(e.httpStatus===401||e.httpStatus===403||e.httpStatus===429)break;}
 }
 return {routes,log,calls};
}
function rank(routes,field){
 // Keep original time-ranked route numbers. Entrance candidates alone are ranked by approach distance.
 const indexed=routes.map((r,i)=>({r,i}));
 if(field==='entry'||field==='exit'){
  const meters=x=>Number.isFinite(x?.m)&&x.m>=0?x.m:Infinity;
  indexed.sort((a,b)=>{const am=meters(a.r[field]),bm=meters(b.r[field]);return am===bm?a.i-b.i:am<bm?-1:1;});
 }
 const out=[];for(const {r,i} of indexed){const x=r[field];if(!x||x.name==='名称未確認')continue;if(!out.some(o=>sameCandidate(o,x)))out.push({...x,routeIndex:i,bestSeconds:field==='entry'?routes.find(v=>sameCandidate(x,v.entry))?.seconds:null,note:x.note+' / 経路'+(i+1)+(r.extra?'・'+r.extra:'')});if(out.length===2)break}return out;
}

// Traffic v0.5.23: advisory geometric proximity only; no assertion of matching carriageway.
function delayText(r){if(!Number.isFinite(r.trafficDelta))return '基準時間なし';const d=r.trafficDelta;return '基準差 '+(d>0?'+':d<0?'−':'')+(Math.abs(d)/60).toFixed(1)+'分';}
function trafficBounds(routes){let south=90,north=-90,west=180,east=-180,count=0;for(const r of routes)for(const shape of geometry.get(r)||[])for(const p of shape){if(!Number.isFinite(p.lat)||!Number.isFinite(p.lng))continue;south=Math.min(south,p.lat);north=Math.max(north,p.lat);west=Math.min(west,p.lng);east=Math.max(east,p.lng);count++;}if(!count||north-south>.45||east-west>.55)return null;return 'bbox:'+ [west-.003,south-.003,east+.003,north+.003].map(x=>x.toFixed(6)).join(',');}
function pointSegment(p,a,b){const k=111320*Math.cos(p.lat*Math.PI/180),ax=(a.lng-p.lng)*k,ay=(a.lat-p.lat)*111320,bx=(b.lng-p.lng)*k,by=(b.lat-p.lat)*111320,dx=bx-ax,dy=by-ay,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/den)):0;return Math.hypot(ax+t*dx,ay+t*dy);}
function validPoint(p){return p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180;}
function nearRoute(links,shapes){for(const link of links){const pts=link?.points;if(!Array.isArray(pts))continue;for(const p of pts){if(!validPoint(p))continue;for(const shape of shapes){for(let j=1;j<shape.length;j++){const a=shape[j-1],b=shape[j];if(Math.min(a.lat,b.lat)-.001>p.lat||Math.max(a.lat,b.lat)+.001<p.lat||Math.min(a.lng,b.lng)-.002>p.lng||Math.max(a.lng,b.lng)+.002<p.lng)continue;if(pointSegment(p,a,b)<=80)return true;}}}}return false;}
function summarizeIncidents(raw,routes,now=Date.now()){
 if(!Array.isArray(raw?.results))throw Error('交通情報の応答形式が不明');
 const hits=[],seen=new Set();let unknown=0,activeCount=0;const limit=300,source=Date.parse(raw.sourceUpdated||''),fresh=Number.isFinite(source)&&source<=now+60000&&now-source<=15*60000;
 for(const [i,x] of raw.results.slice(0,limit).entries()){
  const d=x?.incidentDetails;if(!d){unknown++;continue;}const start=Date.parse(d.startTime||''),end=Date.parse(d.endTime||'');if(Number.isFinite(start)&&start>now||Number.isFinite(end)&&end<now)continue;const key=String(d.id||d.originalId||'row'+i);if(seen.has(key))continue;seen.add(key);activeCount++;
  const links=x?.location?.shape?.links;if(!Array.isArray(links)||!links.some(l=>Array.isArray(l?.points)&&l.points.some(validPoint))){unknown++;continue;}
  const related=routes.map((r,j)=>nearRoute(links,geometry.get(r)||[])?j+1:null).filter(Boolean);if(!related.length)continue;
  const closed=d.roadClosed===true||d.type==='roadClosure';const type=closed?'通行止め情報':({accident:'事故',construction:'工事',congestion:'混雑',roadHazard:'道路障害',weather:'気象'}[d.type]||'交通規制・障害');
  const label=String(d.summary?.value||d.description?.value||d.typeDescription?.value||'詳細なし').slice(0,220);hits.push({related,closed,type,label});
 }
 hits.sort((a,b)=>Number(b.closed)-Number(a.closed));return {state:'ok',sourceUpdated:Number.isFinite(source)?new Date(source).toISOString():null,fresh,hits,activeCount,unknown,truncated:raw.results.length>limit};
}
function drawTraffic(result){const el=$('trafficSummary'),list=$('trafficList');list.replaceChildren();if(result.state!=='ok'){el.textContent='交通規制：'+result.message+'。経路候補は保持。公式情報を確認してください。';return;}
 const stamp=result.sourceUpdated?new Date(result.sourceUpdated).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'}):'不明';
 el.textContent='配信時刻 '+stamp+'｜'+(result.fresh?'':'鮮度未確認・古い可能性あり｜')+'経路近傍の注意情報 '+result.hits.length+'件'+(result.unknown?'／位置不明 '+result.unknown+'件':'')+(result.truncated?'／照合上限超過・一部のみ':'')+'。'+(!result.hits.length?'該当配信なし（規制なしとは限りません）。':'');
 for(const h of result.hits.slice(0,12))list.append(node('div',(h.closed?'⚠ ':'')+h.type+'｜経路'+h.related.join('・')+'の近傍：'+h.label,'route'));
 if(result.hits.length>12)list.append(node('small','ほか '+(result.hits.length-12)+'件（表示上限）'));
}
async function getIncidentTraffic(routes,key,signal,connection){const area=trafficBounds(routes);if(!area)return {state:'skipped',message:'検索範囲が広いか座標不足のため未取得'};if(signal.aborted)return {state:'skipped',message:'中断・時間切れ'};
 const c=new AbortController(),abort=()=>c.abort(),timer=setTimeout(abort,8000);signal.addEventListener('abort',abort,{once:true});
 try{const u=new URL('https://data.traffic.hereapi.com/v7/incidents');u.search=new URLSearchParams({in:area,locationReferencing:'shape',lang:'ja-JP',apiKey:key});const raw=await fetchJson(u,c.signal,'事故・規制',connection);return summarizeIncidents(raw,routes);}catch(e){return {state:'error',message:e.name==='AbortError'?'取得時間切れ・中断':e.message||'取得失敗'};}finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
}

function exactFixed(q,item,items){
 const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
 const allowed=new Set(fixed.map(x=>x[1]).concat([1,2,3].map(i=>'羽田空港 第'+i+'ターミナル')));
 if(!allowed.has(q))return false;
 const target=norm(q),title=norm(item?.title),address=norm(item?.address?.label),a=item?.address||{};
 const variants=new Set([target]);const m=target.match(/^羽田空港第([123])ターミナル$/);
 if(m){variants.add('東京国際空港第'+m[1]+'ターミナル');variants.add('羽田空港(東京国際空港)第'+m[1]+'ターミナル');}
 const region=q==='横浜駅'?/神奈川|kanagawa/i:/東京|tokyo/i;
 const regionValue=[a.state,a.county,a.city,a.label].filter(Boolean).join(' ');
 if(!variants.has(title)||!region.test(regionValue)||!validPoint(item.access?.[0]||item.position))return false;
 // Exact duplicates in the same complex are acceptable; distant identical names require confirmation.
 const p=item.access?.[0]||item.position;
 return !(items||[]).some(x=>x!==item&&variants.has(norm(x.title))&&validPoint(x.access?.[0]||x.position)&&distance(p,x.access?.[0]||x.position)>250);
}
async function run(isFixed=false){invalidate();selected();const id=seq,q=$('q').value.trim();const trace=newTrace(id);showConnection('HERE：検索時に接続方式を確認');if(!q){status('行き先を入力してください。',true);return}if(demoMode){demoResult(q);return}await restoreTask;if(id!==seq)return;const p=position(),key=apiKey();if(!p){status('現在地がありません。GPS取得、または試験用仮現在地を設定してください。',true);return}controller=new AbortController();const currentController=controller,signal=currentController.signal,timer=setTimeout(()=>currentController.abort(),60000);$('search').disabled=true;status('HERE接続方式を確認中…');try{const requestedTime=futureTime();if(requestedTime&&(!document.getElementById('hw515-direct').checked||!key)){$('settings').open=true;status('仮時刻検索はHEREキーと「直接接続を優先」の明示選択が必要です。Workerは現在時刻のみ対応。',true);return;}const connection=await chooseConnection(key,signal,trace);if(id!==seq)return;if(signal.aborted)throw new DOMException('中断','AbortError');showConnection(connection.mode==='worker'?'HERE：共通Worker経由（対応確認済み）':connection.mode==='direct'?'HERE：直接接続（'+connection.reason+'）':'HERE：接続未設定');if(connection.mode==='none'){$('settings').open=true;status('対応WorkerまたはHERE APIキーが必要です。',true);return;}status('行き先を検索中…');const geo=new URL('https://discover.search.hereapi.com/v1/discover');geo.search=new URLSearchParams({q,lang:'ja-JP',at:`${p.lat},${p.lng}`,in:'countryCode:JPN',limit:'5',apiKey:key});const g=await fetchJson(geo,signal,'行き先検索',connection);if(id!==seq)return;const item=g.items?.[0],d=item?.access?.[0]||item?.position;if(!d)throw Error('目的地が見つかりません');if(!(isFixed&&exactFixed(q,item,g.items))&&!confirm('検索する目的地：\n'+(item.title||q)+'\n'+(item.address?.label||'')+'\nこの地点で検索しますか？')){status('検索を中止しました。');return}$('selectedDest').textContent=item.title||q;status('高速経路を取得中…');const outcome=await getRoutes(p,d,key,signal,connection,requestedTime);if(id!==seq)return;const data=outcome.data;if(connection.mode==='direct'){verified=true;keyMessage='';keyUI();}showConnection(connection.mode==='worker'?'HERE：共通Worker経由・経路通信成功':'HERE：直接接続・経路通信成功');if(test){diagnostic={version:'0.5.41',origin:p.label,destination:item.title||q,mode:outcome.mode,timeSpans:outcome.timeSpans,connection:connection.mode,departureTime:outcome.departureTime,routes:(data.routes||[]).map(r=>({notices:r.notices,sections:(r.sections||[]).map(sec=>({summary:sec.summary,polyline:sec.polyline,spans:sec.spans,actions:sec.actions,turnByTurnActions:sec.turnByTurnActions,notices:sec.notices}))}))};diagButton.disabled=false;}if(requestedTime)testTimeLabel.textContent='検索出発時刻：'+new Date(outcome.departureTime).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' JST／将来時刻の予測・実車使用不可';if(outcome.mode==='基本診断'){status('基本経路通信は成功しましたが、高速判定用データを取得できません。候補は表示しません。｜'+outcome.errors.join(' ｜ '),true);return}if(outcome.mode==='簡易')status('簡易条件で取得。Uターン回避・案内詳細の指定なし。標識確認。',true);const rejected=[],routes=[],detours=[];for(const [i,r] of (data.routes||[]).entries()){let parsed=null;try{parsed=parseRoute(r)}catch(_){}if(parsed)routes.push(parsed);else rejected.push({route:i+1,reason:rejectReason(r),notices:blockingNotices(r).map(n=>({code:n.code,severity:n.severity}))});}routes.sort((a,b)=>a.seconds-b.seconds);pruneDetours(routes,detours);if(test&&diagnostic)diagnostic.rejected=rejected;for(const x of rejected)$('routeList').append(node('div','取得経路'+x.route+'：除外／'+x.reason+'（走行候補外）','status'));if(rejected.length)$('routes').open=true;drawSurface({state:'pending',message:'一般道経路を比較中…'});const surfaceTask=getSurface(p,d,key,signal,connection,outcome);if(routes.length){rows('entries',rank(routes,'entry'));rows('exits',rank(routes,'exit'));drawBest(routes[0]);drawComparison(routes);}const near=await searchNearEntries(routes,p,d,key,signal,outcome,connection,t=>{if(id===seq)status(t)});if(id!==seq)return;pruneDetours(routes,detours);if(test&&diagnostic)diagnostic.nearby={calls:near.calls,log:near.log,candidates:near.list.map(x=>({name:x.name,direction:x.direction,kind:x.kind,meters:x.m}))};if(!routes.length){status('高速候補なし：'+(rejected.length?[...new Set(rejected.map(x=>x.reason))].join('／'):'経路未取得')+'。周辺入口指定 '+near.calls+'回。除外経路は使用しないでください。'+(outcome.errors.length?'｜'+outcome.errors.join(' ｜ '):''),true);const surface=await surfaceTask;if(id===seq){drawSurface(surface,null);if(test&&diagnostic){diagnostic.surface=surface;diagnostic.apiTrace=trace.rows.slice();}}return}// Show base results first; optional queries never erase them.
rows('entries',rank(routes,'entry'));rows('exits',rank(routes,'exit'));drawBest(routes[0]);drawComparison(routes);remember(q);
const extra=await supplement(routes,p,d,key,signal,outcome.mode,t=>{if(id===seq)status(t)},connection,outcome.timeSpans,outcome.departureTime);if(id!==seq)return;
pruneDetours(routes,detours);
for(const r of detours){$('routeList').append(node('div',r.entry.name+' → '+r.exit.name+' ／ '+fmtTime(r.seconds)+' ／ '+r.reason,'status'));if(r.extra?.includes('周辺入口'))for(const l of near.log)if(l.name===r.entry.name&&l.direction===r.entry.direction)l.result='入口照合成功・'+r.reason;}
if(detours.length)$('routes').open=true;
if(test&&diagnostic)diagnostic.detours=detours;
drawNearby(near.list,routes,near.log,near.message);rows('entries',rank(routes,'entry'));rows('exits',rank(routes,'exit'));for(const [i,r] of routes.entries()){$('routeList').append(node('div',`経路${i+1}：${r.entry.name}${r.entry.direction?'（'+r.entry.direction+'）':''} → ${r.exit.name}${r.exit.direction?'（'+r.exit.direction+'）':''}｜全${(r.total/1000).toFixed(1)}km・約${Math.round(r.seconds/60)}分・${delayText(r)}${r.extra?'（'+r.extra+'）':''}`,'route'));$('routeList').append(node('div',connectionText(r.connections)+'｜'+junctionText(r.connections)+'｜接続方向・通行可否は未確定','status'));}if(test&&diagnostic){diagnostic.parsed=routes;diagnostic.supplement={calls:extra.calls,log:extra.log};}const best=routes[0];drawBest(best);drawComparison(routes);$('trafficSummary').textContent='最短所要時間 約'+Math.round(best.seconds/60)+'分（'+delayText(best)+'）｜事故・規制確認中…';const trafficTask=requestedTime?Promise.resolve({state:'skipped',message:'仮時刻の経路予測：将来の事故・規制配信は確認できません'}):getIncidentTraffic(routes,key,signal,connection);const surface=await surfaceTask;if(id!==seq)return;drawSurface(surface,best);if(test&&diagnostic)diagnostic.surface=surface;const result=await trafficTask;if(id!==seq)return;drawTraffic(result);$('trafficSummary').textContent='最短所要時間 約'+Math.round(best.seconds/60)+'分（'+delayText(best)+'）｜'+$('trafficSummary').textContent;if(test&&diagnostic){diagnostic.traffic=result;diagnostic.apiTrace=trace.rows.slice();}if(!requestedTime)validationStart(routes,outcome.departureTime,test?'test':'gps',connection.mode,surface);const failed=trace.rows.some(r=>!r.result.includes('応答取得')&&!r.result.startsWith('認証成功'));showConnection((connection.mode==='worker'?'HERE：共通Worker経由':'HERE：直接接続')+'・経路通信成功'+(failed?'／一部通信に失敗・詳細参照':''));status((test?'【仮現在地】':'')+(item.title||q)+'｜高速経路 '+routes.length+'件。周辺入口指定 '+near.calls+'回／別候補検索 '+extra.calls+'回。'+(extra.log.length?extra.log.map(x=>(x.field==='entry'?'入口':'出口')+'：'+x.result).join('／')+'。':'')+'候補不足・名称不明は空欄。名称・方向は試験判定。'+(outcome.mode==='簡易'?' 簡易条件（Uターン回避指定なし・方向未確認）。通常条件エラー：'+outcome.errors.join(' ｜ '):'')+(test?' 実車利用不可。':''),!!test||outcome.mode==='簡易')}catch(e){if(id===seq){if(!trace.rows.length){traceAdd(trace,'未確定','接続確認','未完了');}if(!trace.rows.some(r=>r.stage.startsWith('経路検索')&&r.result.includes('応答取得'))){showConnection('HERE：経路通信未完了／API通信結果を確認');}if(e.httpStatus===401||e.httpStatus===403){keyMessage='認証・権限を確認（接続先）';keyUI()}status(e.name==='AbortError'?'検索タイムアウト／中断。再検索してください。':e.message||'検索に失敗しました。',true)}}finally{clearTimeout(timer);if(id===seq)$('search').disabled=false}}
})();
