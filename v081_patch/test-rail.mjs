import assert from 'node:assert/strict';
import worker,{RailCache,sanitize,liveCount} from './rail-worker.mjs';
const token='test_only_not_a_real_token_1234567890';
const now=Date.now(),iso=n=>new Date(n).toISOString();
const row={'odpt:operator':'odpt.Operator:TokyoMetro','odpt:railway':'odpt.Railway:TokyoMetro.Ginza','odpt:trainInformationText':{ja:'平常 '+token},'dc:date':iso(now-1000),'dct:valid':iso(now+300000),'odpt:frequency':120};
const p=sanitize([row],token,now);assert.equal(liveCount(p,now),1);assert.equal(liveCount(p,now+300001),0);assert.equal(liveCount(sanitize([{...row,'dc:date':null}],token,now),now),0);assert.equal(liveCount(sanitize([{...row,'dct:valid':null}],token,now),now),0);assert.equal(liveCount(sanitize([{...row,'dc:date':iso(now+300000)}],token,now),now),0);assert.equal(liveCount(sanitize([],token,now),now),0);assert(!JSON.stringify(p).includes(token));
let state,upstream=0,fail=false;const env={ODPT_ENABLED:'1',ODPT_REFRESH_SECONDS:'120',ODPT_ACCESS_TOKEN:token,RAIL_ACCESS_TOKEN:token,ASSETS:{fetch:async()=>new Response('static')},RAIL_CACHE:{idFromName:()=>1,get:()=>({fetch:()=>cache.fetch()})}};
const ctx={storage:{get:async()=>state,put:async(k,v)=>{state=structuredClone(v);}}};const cache=new RailCache(ctx,env);const oldFetch=globalThis.fetch;
globalThis.fetch=async()=>{upstream++;await new Promise(r=>setTimeout(r,5));return fail?new Response('',{status:429,headers:{'Retry-After':'900'}}):new Response(JSON.stringify([row]),{status:200});};
const req=(path='/api/odpt/summary',auth=token)=>new Request('https://example.test'+path,{headers:auth?{Authorization:'Bearer '+auth}:{}});
try{
 assert.equal(await (await worker.fetch(req('/'),env)).text(),'static');assert.equal((await worker.fetch(req(undefined,''),env)).status,401);assert.equal((await worker.fetch(req('/api/odpt/summary?x=1'),env)).status,400);assert.equal((await worker.fetch(req(),{...env,ODPT_ENABLED:'0'})).status,503);assert.equal(upstream,0);
 const rs=await Promise.all([worker.fetch(req(),env),worker.fetch(req(),env),worker.fetch(req(),env)]);assert.equal(upstream,1);const body=await rs[0].json();assert.equal(body.relay.liveCount,1);assert.equal(body.relay.refreshSeconds,120);assert(Date.parse(body.relay.nextAttemptAt)>Date.now());assert(!JSON.stringify(body).includes(token));assert.equal((await worker.fetch(req(),env)).status,200);assert.equal(upstream,1);
 state.lastAttempt=Date.now()-121000;fail=true;const stale=await (await worker.fetch(req(),env)).json();assert.equal(stale.relay.error,'HTTP 429');assert(Date.parse(stale.relay.nextAttemptAt)>=Date.now()+899000);assert.equal(stale.fetchedAt,body.fetchedAt);assert.equal(upstream,2);state.lastAttempt=Date.now()-121000;await worker.fetch(req(),env);assert.equal(upstream,2);
 const restart=new RailCache(ctx,env);await restart.fetch();assert.equal(upstream,2);state.payload.entries[0].validUntil=iso(now-1);const expired=await(await worker.fetch(req(),env)).json();assert.equal(expired.relay.liveCount,0);
 console.log('PASS: auth, static routing, disabled, coalescing, rate limit/backoff, expiry, missing dates, redaction, stale fallback');
}finally{globalThis.fetch=oldFetch;}
