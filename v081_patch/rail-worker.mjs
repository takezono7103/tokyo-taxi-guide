// rc53: private same-origin ODPT relay; no GPS, report, or business data.
const PATH='/api/odpt/summary';
const API='https://api.odpt.org/api/v4/odpt:TrainInformation';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const keyOK=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{32,128}$/.test(s);
async function authorized(req,env){
 const expected=env.RAIL_ACCESS_TOKEN,actual=(req.headers.get('Authorization')||'').match(/^Bearer ([A-Za-z0-9_-]{32,128})$/)?.[1];
 if(!keyOK(expected)||!keyOK(actual))return false;
 const e=new TextEncoder(),a=new Uint8Array(await crypto.subtle.digest('SHA-256',e.encode(expected))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',e.encode(actual)));let d=0;for(let i=0;i<a.length;i++)d|=a[i]^b[i];return d===0;
}
const enabled=env=>env.ODPT_ENABLED==='1'&&typeof env.ODPT_ACCESS_TOKEN==='string'&&!!env.ODPT_ACCESS_TOKEN.trim()&&keyOK(env.RAIL_ACCESS_TOKEN);
const getTime=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;
function clean(v,limit,secret){if(v&&typeof v==='object')v=v.ja||v.en||'';if(typeof v!=='string')return '';return v.split(secret).join('[redacted]').split(encodeURIComponent(secret)).join('[redacted]').replace(/\s+/g,' ').trim().slice(0,limit);}
export function sanitize(rows,secret,now=Date.now()){
 if(!Array.isArray(rows))throw Error('format');
 return {schema:1,ok:true,fetchedAt:new Date(now).toISOString(),provider:'ODPT TrainInformation',note:'対象事業者のみ。0件は平常を意味しない。',entries:rows.slice(0,150).filter(r=>r&&typeof r==='object'&&!Array.isArray(r)).map(r=>({operator:clean(r['odpt:operator'],70,secret).replace('odpt.Operator:',''),railway:clean(r['odpt:railway'],70,secret).replace('odpt.Railway:',''),message:clean(r['odpt:trainInformationText']||r['odpt:trainInformationStatus'],200,secret),sourceUpdated:clean(r['dc:date'],45,secret),validUntil:clean(r['dct:valid'],45,secret),frequencySeconds:Number.isFinite(r['odpt:frequency'])&&r['odpt:frequency']>0?r['odpt:frequency']:null}))};
}
export function liveCount(payload,now=Date.now()) {return (payload?.entries||[]).filter(r=>{const from=getTime(r.sourceUpdated),until=getTime(r.validUntil);return Number.isFinite(from)&&from<=now+120000&&now-from<1200000&&Number.isFinite(until)&&until>now&&until>=from;}).length;}
function interval(env,payload){const n=Number(env.ODPT_REFRESH_SECONDS||300);const base=Number.isFinite(n)?Math.max(120,Math.min(3600,Math.ceil(n))):300;const f=(payload?.entries||[]).map(r=>r.frequencySeconds).filter(v=>Number.isFinite(v)&&v>0);return Math.max(base,f.length?Math.min(...f):300)*1000;}
function nextAttempt(env,state){return Math.max((state.lastAttempt||0)+interval(env,state.payload),state.retryAt||0,state.error==='HTTP 429'?(state.lastAttempt||0)+600000:0);}
function retryAfter(v,now){if(!v)return 0;const seconds=/^\d+$/.test(v)?Number(v)*1000:Date.parse(v)-now;return Number.isFinite(seconds)&&seconds>0?now+seconds:0;}

function safeError(e){return ['timeout','format','size','redirect','network'].includes(e)?e:/^HTTP [45]\d\d$/.test(e)?e:'network';}
export class RailCache {
 constructor(ctx,env){this.ctx=ctx;this.env=env;this.pending=null;}
 async refresh(){
  if(this.pending)return this.pending;
  this.pending=this.doRefresh().finally(()=>{this.pending=null;});return this.pending;
 }
 async doRefresh(){
  const env=this.env,storage=this.ctx.storage,now=Date.now();
  let state=await storage.get('rail-v1')||{};
  if(state.lastAttempt&&now<nextAttempt(env,state))return state;
  // Persist attempt before external fetch. A restart cannot bypass throttling.
  state={...state,lastAttempt:now};await storage.put('rail-v1',state);
  const secret=env.ODPT_ACCESS_TOKEN.trim(),url=new URL(API);url.searchParams.set('acl:consumerKey',secret);
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);let failure='network',retryAt=0;
  try{
   const res=await fetch(url,{signal:ctl.signal,redirect:'manual',headers:{Accept:'application/json'}});
   if(res.status>=300&&res.status<400){failure='redirect';throw Error();}
   if(!res.ok){failure='HTTP '+res.status;retryAt=retryAfter(res.headers.get('retry-after'),Date.now());throw Error();}
   failure='size';if(Number(res.headers.get('content-length'))>1048576)throw Error();
   const reader=res.body?.getReader();if(!reader){failure='format';throw Error();}let bytes=0,body='';const decoder=new TextDecoder();
   while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>1048576){await reader.cancel();throw Error();}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();
   failure='format';const payload=sanitize(JSON.parse(body),secret,Date.now());
   state={lastAttempt:now,payload,error:''};
  }catch(_){const error=ctl.signal.aborted?'timeout':safeError(failure);const failures=(Number(state.failures)||0)+1;const backoff=Math.min(3600000,300000*2**Math.min(failures-1,4));state={...state,error,failures,retryAt:Math.max(retryAt,Date.now()+backoff,error==='HTTP 429'?Date.now()+600000:0)};}
  finally{clearTimeout(timer);}
  await storage.put('rail-v1',state);return state;
 }
 async fetch(){
  if(!enabled(this.env))return json({ok:false,error:'ODPT relay disabled or secrets missing'},503);
  const state=await this.refresh();const p=state.payload;
  if(!p)return json({ok:false,error:state.error||'no data',lastAttempt:state.lastAttempt,nextAttemptAt:new Date(nextAttempt(this.env,state)).toISOString()},502);
  const now=Date.now();return json({...p,relay:{lastAttempt:new Date(state.lastAttempt).toISOString(),liveCount:liveCount(p,now),error:state.error||'',refreshSeconds:interval(this.env,p)/1000,nextAttemptAt:new Date(nextAttempt(this.env,state)).toISOString(),servedAt:new Date(now).toISOString()}});
 }
}
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname!==PATH)return env.ASSETS.fetch(request);
  if(request.method!=='GET')return json({ok:false,error:'method denied'},405);
  if(url.search)return json({ok:false,error:'query denied'},400);
  if(request.headers.get('Sec-Fetch-Site')==='cross-site')return json({ok:false,error:'cross-site denied'},403);
  if(!await authorized(request,env))return json({ok:false,error:'relay authentication required'},401);
  if(!enabled(env))return json({ok:false,error:'ODPT relay disabled or secrets missing'},503);
  try{return await env.RAIL_CACHE.get(env.RAIL_CACHE.idFromName('odpt-singleton-v1')).fetch('https://rail-cache.internal/refresh');}catch(_){return json({ok:false,error:'relay unavailable'},502);}
 },
 async scheduled(_event,env,ctx){
  // Off by default. Opt in only after confirming ODPT access terms and quota.
  if(env.ODPT_CRON_ENABLED!=='1'||!enabled(env))return;
  ctx.waitUntil(env.RAIL_CACHE.get(env.RAIL_CACHE.idFromName('odpt-singleton-v1')).fetch('https://rail-cache.internal/refresh').then(()=>{},()=>{}));
 }
};
