(() => {'use strict';
const root=document.getElementById('highwaySearchV054');if(!root)return;
const $=id=>document.getElementById('hw54-'+id), db=window.TAXI_HIGHWAY_DB||[], fixed=[['渋谷','渋谷駅'],['池袋','池袋駅'],['上野','上野駅'],['東京駅','東京駅'],['新宿','新宿駅'],['有明','東京ビッグサイト'],['品川','品川駅'],['六本木','六本木交差点'],['銀座','銀座四丁目交差点'],['お台場','フジテレビ本社'],['豊洲','豊洲駅'],['横浜','横浜駅']];
let test=null,active=null,seq=0,controller=null,demoMode=false,diagnostic=null;
const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
function status(t,w=false){$('status').textContent=t;$('status').classList.toggle('warn',w)}
function position(){if(test)return {...test,label:'仮現在地（六本木）'};const p=window.taxiHighwayPositionV054;if(p?.mode==='on'&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Number.isFinite(p.fixAt)&&Date.now()-p.fixAt<30000&&p.fixAt<=Date.now()+1000)return {...p,label:'メインGPS'};return null}
function refresh(){const p=position();$('gps').textContent=p?(test?'仮位置':'GPS OK'):'GPS 待ち';$('origin').textContent=p?`${p.label} ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`:'メインGPS待ち／メインGPS取得を押す';}
const tab=document.querySelector('[data-tab="highwaySearchV054"]');
function visibleRefresh(){if(root.classList.contains('active')&&!document.hidden)refresh()}
document.addEventListener('taxi:highway-position-v054',visibleRefresh);window.addEventListener('focus',visibleRefresh);setInterval(visibleRefresh,3000);tab.addEventListener('click',refresh);refresh();
$('loc').onclick=()=>{demoMode=false;test=null;invalidate();modeLabel();refresh();if(position()){status('メインGPS取得済み。行き先を選択してください。');return}const on=document.getElementById('dash-gps-on');if(on&&!on.disabled)on.click();status('メインGPSの測位待ちです。GPS OKになったら行き先を選択してください。')};
function rows(id,items){const el=$(id);el.replaceChildren();for(let i=0;i<2;i++){const x=items[i],r=node('div','','result');r.append(node('small','第'+(i+1)));const n=node('div',x?.name||'候補なし','name');if(x)n.append(node('span',x.note||'','sub'));r.append(n,node('div',x&&Number.isFinite(x.m)?(x.m/1000).toFixed(1)+' km':'—','km'));el.append(r)}}
const diagButton=node('button','仮位置の検索診断JSONを保存');diagButton.type='button';diagButton.disabled=true;diagButton.style.cssText='margin:8px 0;width:100%;padding:8px';$('routes').append(diagButton);diagButton.onclick=()=>{if(!diagnostic||!test)return;const blob=new Blob([JSON.stringify(diagnostic,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='highway_diagnostic_v0508_'+Date.now()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)};
function clear(){diagnostic=null;diagButton.disabled=true;rows('entries',[]);rows('exits',[]);$('routeList').replaceChildren();$('routes').open=false}clear();
function invalidate(){seq++;controller?.abort();active=null;$('search').disabled=false;clear()}
function selected(){const q=$('q').value.trim();for(const b of root.querySelectorAll('[data-dest]'))b.classList.toggle('sel',b.dataset.dest===q);$('dom').classList.toggle('sel',/^羽田空港 第[12]ターミナル$/.test(q));$('selectedDest').textContent=q||'未選択';}
function dest(q){$('q').value=q;selected();run()}
for(const [label,q] of fixed){const b=node('button',label);b.dataset.dest=q;$('fixed').append(b)}
for(const b of root.querySelectorAll('[data-dest]'))b.onclick=()=>{$('terminal').open&&$('terminal').close();dest(b.dataset.dest)};
$('dom').onclick=()=>{$('terminal').showModal()};$('cancel').onclick=()=>$('terminal').close();$('form').onsubmit=e=>{e.preventDefault();run()};$('q').oninput=()=>{invalidate();selected();status('行き先を入力後、検索を押してください。')};
$('clear').onclick=()=>{invalidate();status('検索結果をクリアしました。')};$('testOrigin').onclick=()=>{invalidate();demoMode=false;modeLabel();test={lat:35.6631,lng:139.7315};refresh();status('六本木の仮位置です。実車の判断には使わないでください。',true)};
$('voice').onclick=()=>{const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){status('音声認識非対応。iPadキーボードの音声入力を利用してください。',true);return}try{const r=new R();r.lang='ja-JP';r.onresult=e=>{$('q').value=e.results[0][0].transcript;invalidate();selected();status('入力を確認して検索してください。')};r.onerror=()=>status('音声入力に失敗しました。文字入力も利用できます。',true);r.start()}catch(_){status('音声入力を開始できません。',true)}};
function modeLabel(){ $('mode').textContent=demoMode?'デモ中（実経路ではありません）':'実検索モード'; $('demo').textContent=demoMode?'デモ終了・実検索へ':'デモ開始'; $('mode').classList.toggle('warn',demoMode); }
function demoResult(q){
  // No synthetic navigation candidates: only clearly labelled UI test fixtures.
  const isHaneda=/^羽田空港 第[123]ターミナル$/.test(q);
  const entries=isHaneda?[{name:'飯倉',m:800,note:'画面見本・実経路ではない'},{name:'芝公園',m:2000,note:'画面見本・実経路ではない'}]:[{name:'試験入口 A',m:800,note:'架空の表示テスト'},{name:'試験入口 B',m:2000,note:'架空の表示テスト'}];
  const exits=q==='羽田空港 第1ターミナル'?[{name:'空港中央',m:700,note:'画面見本・実経路ではない'},{name:'空港西',m:2000,note:'画面見本・実経路ではない'}]:[{name:'試験出口 A',m:700,note:q+'／架空の表示テスト'},{name:'試験出口 B',m:2000,note:q+'／架空の表示テスト'}];
  rows('entries',entries);rows('exits',exits);status('【デモ】'+q+'｜画面操作の確認用。候補名・距離は仮データ。実車利用不可。',true);
}
$('demo').onclick=()=>{invalidate();demoMode=!demoMode;modeLabel();selected();if(demoMode){const q=$('q').value.trim();if(q)demoResult(q);else status('【デモ】行き先を選択してください。',true)}else status('実検索に戻りました。行き先を選択または検索してください。')};
modeLabel();selected();
window.addEventListener('pagehide',()=>{$('key').value='';controller?.abort()});
if(location.hash==='#highway')tab.click();
function apiKey(){return $('key').value.trim()||document.getElementById('pgHereKey')?.value.trim()||''}
async function fetchJson(url,signal,stage){
 const r=await fetch(url,{signal,cache:'no-store',referrerPolicy:'origin'});
 if(!r.ok){
  const hint=r.status===401?'APIキー・許可ドメインを確認':r.status===403?'日本の経路検索権限を確認':r.status===429?'利用上限を確認':'リクエスト条件を確認';
  let detail='';try{const j=await r.json();const values=[j.title,j.cause,j.code,j.error_description,j.message,j.error,...(Array.isArray(j.details)?j.details.flatMap(x=>[x?.message,x?.cause,x?.code]):[])];detail=values.filter(x=>typeof x==='string'||typeof x==='number').map(String).join(' / ');const key=url.searchParams.get('apiKey');if(key){detail=detail.split(key).join('[非表示]').split(encodeURIComponent(key)).join('[非表示]')}detail=detail.replace(/(?:apiKey|apikey|token|authorization)\s*[:=]\s*[^\s&,;]+/gi,'[認証情報非表示]').slice(0,360)}catch(_){}
  const e=Error('HERE '+stage+' HTTP '+r.status+'（'+hint+'）'+(detail?'：'+detail:'：詳細応答なし'));e.httpStatus=r.status;throw e;
 }return r.json();
}
async function getRoutes(p,d,key,signal){
 const base={transportMode:'car',origin:`${p.lat},${p.lng}`,destination:`${d.lat},${d.lng}`,apiKey:key};
 const modes=[{label:'詳細',params:{routingMode:'fast',alternatives:'2',return:'summary,polyline,actions,instructions,turnByTurnActions',spans:'streetAttributes,length,names,routeNumbers,accessAttributes',lang:'ja-JP','avoid[features]':'uTurns'}},{label:'通常',params:{routingMode:'fast',alternatives:'2',return:'summary,polyline,actions,instructions',spans:'streetAttributes,length',lang:'ja-JP','avoid[features]':'uTurns'}},{label:'簡易',params:{alternatives:'2',return:'summary,polyline',spans:'streetAttributes,length'}},{label:'基本診断',params:{return:'summary'}}];
 let errors=[];
 for(const m of modes){const u=new URL('https://router.hereapi.com/v8/routes');u.search=new URLSearchParams({...base,...m.params});try{const data=await fetchJson(u,signal,'経路検索・'+m.label);return {data,mode:m.label,errors}}catch(e){if(e.httpStatus!==400)throw e;errors.push(e.message);if(signal.aborted)throw e;status('HTTP 400：'+m.label+'条件で失敗。条件を減らして診断中…',true)}}
 throw Error(errors.join(' ｜ '));
}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function decode(s){let i=0;function u(){let n=0,b,shift=0;do{if(i>=s.length||shift>45)throw Error('polyline形式異常');b=alphabet.indexOf(s[i++]);if(b<0)throw Error('polyline形式異常');n+=(b&31)*2**shift;shift+=5}while(b&32);return n}function signed(){const n=u();return n%2?-(n+1)/2:n/2}if(u()!==1)throw Error('polylineバージョン不明');const h=u(),scale=10**(h&15),dim=(h>>4)&7;let a=0,b=0;const out=[];while(i<s.length){a+=signed();b+=signed();if(dim)signed();out.push({lat:a/scale,lng:b/scale})}return out}
function distance(a,b){const rad=Math.PI/180,dlat=(b.lat-a.lat)*rad,dlon=(b.lng-a.lng)*rad;return 12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlon/2)**2)))}
function norm(s){return String(s||'').normalize('NFKC').replace(/出入口|入口|出口|IC|インターチェンジ/gi,'').trim()}
// Observed route boundary, corroborated by official exit listing and MapFan westbound exit marker.
// Not a general-purpose or officially surveyed ramp-coordinate database.
const observedExits=[{name:'空港中央',lat:35.558287,lng:139.780002,endLat:35.552877,endLng:139.786469,sign:/第[１２12]ターミナル/,note:'湾岸線西行き・経路座標照合（試験）'}];
function candidate(section,spans,pts,index,kind,boundary=index){
 const sp=spans[index],end=spans[index+1]?.offset??pts.length-1,offset=kind==='in'?sp.offset:end;
 const split=spans[boundary]?.offset??offset,point=pts[offset],splitPoint=pts[split];if(!point||!splitPoint)return {name:'名称未確認',note:'高速区間境界'};
 const actions=section.actions?.length?section.actions:(section.turnByTurnActions||[]);
 const relevant=actions.filter(a=>Number.isInteger(a.offset)&&Math.abs(a.offset-split)<=3&&(kind==='in'?a.action==='ramp':a.action==='exit'));
 const txt=relevant.map(a=>a.instruction||'').join(' ');
 const official=['空港中央','空港西','湾岸環八','羽田','飯倉','芝公園','渋谷','高樹町','平和島','護国寺','芝浦','霞が関'];
 const names=[...new Set([...official,...db.map(x=>norm(x.name))])].filter(n=>n.length>=2).sort((a,b)=>b.length-a.length);
 const explicit=names.find(n=>txt.includes(n+(kind==='in'?'入口':'出口')));
 if(explicit)return {name:explicit,note:'HERE分岐案内名・方向確認要'};
 if(kind==='out'){
  const match=observedExits.find(x=>distance(splitPoint,x)<180&&distance(point,{lat:x.endLat,lng:x.endLng})<200&&x.sign.test(txt));
  if(match)return {name:match.name,note:match.note};
 }
 const close=db.filter(x=>kind==='in'?!/出口$/.test(x.name):!/入口$/.test(x.name)).map(x=>({...x,d:Math.min(distance(point,x),distance(splitPoint,x))})).filter(x=>x.d<=400).sort((a,b)=>a.d-b.d);
 const hit=close[0];if(!hit||close.some(x=>norm(x.name)!==norm(hit.name)&&x.d-hit.d<80))return {name:'名称未確認',note:'高速区間境界・標識確認'};
 return {name:norm(hit.name),note:'DB位置推定・方向未確認'};
}
function parseRoute(route){let total=0,seconds=0,first=null,last=null;const bad=(route.notices||[]).some(n=>n.severity==='critical'||/^violated/i.test(n.code||''));if(bad)return null;for(const sec of route.sections||[]){if((sec.notices||[]).some(n=>n.severity==='critical'||/^violated/i.test(n.code||'')))return null;const len=sec.summary?.length,dur=sec.summary?.duration;if(!Number.isFinite(len)||!Number.isFinite(dur))return null;const spans=sec.spans||[];if(!spans.length||!sec.polyline)return null;const pts=decode(sec.polyline),attrs=s=>Array.isArray(s.streetAttributes)?s.streetAttributes:(Array.isArray(s.attributes)?s.attributes:[]),isHigh=s=>attrs(s).some(a=>a==='motorway'||a==='controlledAccessHighway')||(Array.isArray(s.accessAttributes)&&s.accessAttributes.includes('tollRoad')&&(s.names||[]).some(n=>/首都高|首都高速|Shuto Expressway|Metropolitan Expressway/i.test(n.value||''))),isRamp=s=>attrs(s).includes('ramp');let cum=0;const before=[];for(const sp of spans){if(!Number.isFinite(sp.length)||sp.length<0||!Number.isInteger(sp.offset)||sp.offset<0||sp.offset>=pts.length)return null;before.push(cum);cum+=sp.length}if(Math.abs(cum-len)>Math.max(100,len*.03))return null;let a=spans.findIndex(isHigh),b=spans.findLastIndex?spans.findLastIndex(isHigh):(()=>{for(let j=spans.length-1;j>=0;j--)if(isHigh(spans[j]))return j;return -1})();if(a>=0){while(a>0&&isRamp(spans[a-1]))a--;const exitSplit=Math.min(b+1,spans.length-1);while(b<spans.length-1&&isRamp(spans[b+1]))b++;if(!first)first={...candidate(sec,spans,pts,a,'in'),m:total+before[a],already:a===0&&total===0};last={...(isHigh(spans[b])?{name:'名称未確認',note:'高速上到着または出口不明'}:candidate(sec,spans,pts,b,'out',exitSplit)),at:total+before[b]+spans[b].length}}total+=len;seconds+=dur}if(!first||!last)return null;if(first.already)first={name:'高速上／入口なし',m:0,note:'経路開始時点で高速区間'};return {entry:first,exit:{name:last.name,m:Math.max(0,total-last.at),note:last.note},total,seconds}}
function rank(routes,field){const out=[];for(const [i,r] of routes.entries()){const x=r[field];if(x.name==='名称未確認')continue;if(!out.some(o=>o.name===x.name))out.push({...x,note:x.note+' / 経路'+(i+1)});if(out.length===2)break}return out}
async function run(){invalidate();selected();const id=seq,q=$('q').value.trim();if(!q){status('行き先を入力してください。',true);return}if(demoMode){demoResult(q);return}const p=position(),key=apiKey();if(!p){status('現在地がありません。GPS取得、または試験用仮現在地を設定してください。',true);return}if(!key){$('settings').open=true;status('HERE APIキーが必要です。設定に一時入力して再検索してください。',true);return}controller=new AbortController();const currentController=controller,signal=currentController.signal,timer=setTimeout(()=>currentController.abort(),40000);$('search').disabled=true;status('行き先を検索中…');try{const geo=new URL('https://discover.search.hereapi.com/v1/discover');geo.search=new URLSearchParams({q,lang:'ja-JP',at:`${p.lat},${p.lng}`,in:'countryCode:JPN',limit:'5',apiKey:key});const g=await fetchJson(geo,signal,'行き先検索');if(id!==seq)return;const item=g.items?.[0],d=item?.access?.[0]||item?.position;if(!d)throw Error('目的地が見つかりません');if(!confirm('検索する目的地：\n'+(item.title||q)+'\n'+(item.address?.label||'')+'\nこの地点で検索しますか？')){status('検索を中止しました。');return}status('高速経路を取得中…');const outcome=await getRoutes(p,d,key,signal);if(id!==seq)return;const data=outcome.data;if(test){diagnostic={version:'0.5.8',origin:'仮現在地（六本木）',destination:item.title||q,mode:outcome.mode,routes:(data.routes||[]).map(r=>({sections:(r.sections||[]).map(sec=>({summary:sec.summary,polyline:sec.polyline,spans:sec.spans,actions:sec.actions,turnByTurnActions:sec.turnByTurnActions,notices:sec.notices}))}))};diagButton.disabled=false;}if(outcome.mode==='基本診断'){status('基本経路通信は成功しましたが、高速判定用データを取得できません。候補は表示しません。｜'+outcome.errors.join(' ｜ '),true);return}if(outcome.mode==='簡易')status('簡易条件で取得。Uターン回避・案内詳細の指定なし。標識確認。',true);const routes=(data.routes||[]).map(parseRoute).filter(Boolean).sort((a,b)=>a.seconds-b.seconds);if(!routes.length){status('経路通信は成功しましたが、高速区間を判定できませんでした。一般道経路のみ、または経路情報不足の可能性があります。'+(outcome.errors.length?'｜'+outcome.errors.join(' ｜ '):''),true);return}rows('entries',rank(routes,'entry'));rows('exits',rank(routes,'exit'));for(const [i,r] of routes.entries())$('routeList').append(node('div',`経路${i+1}：${r.entry.name} → ${r.exit.name}｜全${(r.total/1000).toFixed(1)}km・約${Math.round(r.seconds/60)}分`,'route'));if(test&&diagnostic){diagnostic.parsed=routes;$('routes').open=true;}status((test?'【仮現在地】':'')+(item.title||q)+'｜高速経路 '+routes.length+'件。候補不足・名称不明は空欄。名称・方向は試験判定。'+(outcome.mode==='簡易'?' 簡易条件（Uターン回避指定なし・方向未確認）。通常条件エラー：'+outcome.errors.join(' ｜ '):'')+(test?' 実車利用不可。':''),!!test||outcome.mode==='簡易')}catch(e){if(id===seq)status(e.name==='AbortError'?'検索タイムアウト／中断。再検索してください。':e.message||'検索に失敗しました。',true)}finally{clearTimeout(timer);if(id===seq)$('search').disabled=false}}
})();
