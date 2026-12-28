/* v0.8.1: deliberately scoped to /cockpit-emergency/ only.
 * No main application, authentication response, user data or API is cached. */
'use strict';
const SCOPE=new URL('./',self.location.href);
const SHELL=SCOPE.href;
const CACHE='taxi-cockpit-emergency-shell-v081';
const MARK='taxi-cockpit-emergency-shell-v081';
async function installShell(){
  const res=await fetch(new Request(SHELL,{cache:'no-store',credentials:'same-origin',redirect:'error'}));
  if(!res.ok||res.redirected||res.url!==SHELL||!/^text\/html\b/i.test(res.headers.get('Content-Type')||''))throw Error('予備画面を取得できません');
  const html=await res.clone().text();
  if(!html.includes('<!-- '+MARK+' -->')||html.length>100000)throw Error('予備画面形式が異なります');
  const c=await caches.open(CACHE);
  await c.put(SHELL,res);
}
self.addEventListener('install',e=>{e.waitUntil((async()=>{await installShell();await self.skipWaiting()})())});
self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||r.mode!=='navigate'||r.url!==SHELL)return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE),cached=await c.match(SHELL);
    if(cached)return cached;
    // Cache evicted: never silently cache an auth page or use another origin.
    try{return await fetch(r)}catch(_){return new Response('<!doctype html><meta charset="utf-8"><title>予備起動未準備</title><h1>予備起動未準備</h1><p>オンライン復旧後に通常画面から再準備してください。</p>',{status:503,headers:{'Content-Type':'text/html; charset=utf-8'}})}
  })());
});
