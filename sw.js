/* RTG app shell. Never cache or alter browser save data. Network-first navigation prevents stale releases. */
const CACHE='rtg-pwa-0611-v1';
const ROOT=new URL('./',self.location.href);
const INDEX=new URL('index.html',ROOT).href;
const ASSETS=['manifest.webmanifest','rtg-icon.svg','rtg-icon-180.png','rtg-icon-192.png','rtg-icon-512.png'].map(p=>new URL(p,ROOT).href);
self.addEventListener('install',event=>event.waitUntil((async()=>{
const cache=await caches.open(CACHE);
await cache.addAll([INDEX,...ASSETS].map(url=>new Request(url,{cache:'reload'})));
await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
const keys=await caches.keys();
await Promise.all(keys.filter(k=>k.startsWith('rtg-pwa-')&&k!==CACHE).map(k=>caches.delete(k)));
await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
const req=event.request;
if(req.method!=='GET')return;
const url=new URL(req.url);
if(url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
if(req.mode==='navigate'&&(url.pathname===ROOT.pathname||url.pathname===new URL(INDEX).pathname)){
event.respondWith((async()=>{
const cache=await caches.open(CACHE);
try{const res=await fetch(req,{cache:url.searchParams.has('rtg_update')?'no-store':'no-cache'});if(res.ok&&res.headers.get('content-type')?.includes('text/html')){try{await cache.put(INDEX,res.clone())}catch(e){}return res}
if(res.status<500)return res;return await cache.match(INDEX)||res;
}catch(e){return await cache.match(INDEX)||new Response('RTG: 인터넷에 연결한 뒤 다시 실행해 주세요.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}
})());return;
}
if(ASSETS.includes(url.href))event.respondWith((async()=>{const cache=await caches.open(CACHE);return await cache.match(req)||fetch(req)})());
});
