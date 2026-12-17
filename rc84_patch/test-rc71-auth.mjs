import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./taxi_cockpit_v070_rc84_test.html',import.meta.url),'utf8');
const ui=html.match(/<script id="rc70UI">([\s\S]*?)<\/script>/)[1];
const fn=ui.slice(ui.indexOf('function auth(which)'),ui.indexOf("$('rc70RoadSave').onclick="));
// Model the actual highway.js input-listener contract: assigning value alone does NOT update the closure key.
// Network and session storage are mocked; no real credentials or network calls.
class Field extends EventTarget {value='';disabled=false;}
const els=Object.fromEntries(['rc70RoadToken','rc70RailToken','hw516-token','hw522-session-save','hw516-auth-check','hw516-auth-clear','rc70RoadSave','rc70RailSave','rc70RoadCheck','rc70RailCheck','rc70RoadClear','rc70RailClear'].map(id=>[id,new Field()]));
let key='',stored='',status='',notice='',events=0,checks=0,saves=0,paints=0,allow=true,confirmOK=true,railCalls=0;
const accepted='A'.repeat(64),rejected='B'.repeat(64),rail=new Field(),connect=new Field(),railClear=new Field();
els['hw516-token'].addEventListener('input',()=>{events++;stored='';key=els['hw516-token'].value.trim();status='未確認';});
els['hw522-session-save'].click=()=>{saves++;if(!/^[A-Za-z0-9]{32,128}$/.test(key)){status='未入力';return;}if(key!==accepted){status='HTTP 401';return;}stored=key;status='認証成功';};
els['hw516-auth-check'].click=()=>{checks++;status=key===accepted?'認証成功':'HTTP 401';};
els['hw516-auth-clear'].click=()=>{key='';stored='';els['hw516-token'].value='';status='解除';};
connect.click=()=>{railCalls++;assert.equal(rail.value,'R'.repeat(32));};railClear.click=()=>{};
const context=vm.createContext({$:id=>els[id],C:{tokenOK:v=>/^[A-Za-z0-9_-]{32,128}$/.test(v)},allowed:()=>allow,confirm:()=>confirmOK,railField:()=>rail,railButton:k=>k==='connect'?connect:railClear,click:e=>{if(!e||e.disabled)return false;e.click();return true;},say:t=>notice=t,paint:()=>paints++,Event,window:{}});
// The actual save/check/clear wiring in the shipped page, not a separately rewritten helper.
const start=ui.indexOf("$('rc70RoadSave').onclick=");const end=ui.indexOf("$('rc70RoadDetail').onclick=");
vm.runInContext(fn+ui.slice(start,end),context);
// Regression: rc70's old sequence produces no internal key even though input.value has it.
els['hw516-token'].value=accepted;els['hw522-session-save'].click();assert.equal(status,'未入力');assert.equal(events,0);assert.equal(stored,'');
// Correct new path updates the shared closure and uses the existing handler.
els.rc70RoadToken.value=accepted;els.rc70RoadSave.onclick();assert.equal(events,1);assert.equal(stored,accepted);assert.equal(status,'認証成功');assert.equal(els.rc70RoadToken.value,'');assert.equal(paints,1);
els.rc70RoadCheck.onclick();assert.equal(checks,1);assert.equal(status,'認証成功');
// Legacy clear is reflected in the same state; legacy input and new confirmation likewise.
els['hw516-auth-clear'].click();assert.equal(stored,'');assert.equal(key,'');els['hw516-token'].value=accepted;els['hw516-token'].dispatchEvent(new Event('input',{bubbles:true}));els['hw522-session-save'].click();els.rc70RoadCheck.onclick();assert.equal(stored,accepted);assert.equal(checks,2);
els.rc70RoadClear.onclick();assert.equal(stored,'');assert.equal(key,'');
// Format rejection, cancellation and safety checks never trigger save or input.
const before=saves,ev=events;els.rc70RoadToken.value='x'.repeat(31);els.rc70RoadSave.onclick();els.rc70RoadToken.value='x'.repeat(31)+'_';els.rc70RoadSave.onclick();assert.equal(saves,before);assert.equal(events,ev);
els.rc70RoadToken.value=accepted;confirmOK=false;els.rc70RoadSave.onclick();assert.equal(saves,before);confirmOK=true;allow=false;els.rc70RoadSave.onclick();assert.equal(saves,before);allow=true;
// Failure is not reported as success; existing auth handler provides result.
els.rc70RoadToken.value=rejected;els.rc70RoadSave.onclick();assert.equal(status,'HTTP 401');assert.equal(stored,'');assert.match(notice,/結果を確認/);
// Busy check must not start another request.
els['hw522-session-save'].disabled=true;const ch=checks;els.rc70RoadCheck.onclick();assert.equal(checks,ch);assert.match(notice,/処理中/);els['hw522-session-save'].disabled=false;
// Railway behavior remains unchanged and does not touch road state.
const oldEvents=events;els.rc70RailToken.value='R'.repeat(32);els.rc70RailSave.onclick();assert.equal(railCalls,1);assert.equal(events,oldEvents);assert.equal(els.rc70RailToken.value,'');
assert.doesNotMatch(fn,/localStorage|sessionStorage|fetch\(/);assert.match(ui,/safe\(read\('hw516-auth-status'\)\)/);assert.match(ui,/safe\(read\('hw522-session-state'\)\)/);
console.log('PASS rc71: reproduce rc70 failure, input event before save, shared legacy auth and clear, invalid formats, cancel, failure, busy guard, unchanged rail delegation. Mock network/storage.');
