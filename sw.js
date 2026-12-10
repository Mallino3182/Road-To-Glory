/* RTG app shell. Never cache or alter browser save data. Network-first navigation prevents stale releases. */
const CACHE='rtg-pwa-0618-v1';
const PHOTO_CACHE="rtg-portraits-v2", LOCAL_CACHE="rtg-local-portraits-v1", LOCAL_LIMIT=800;
const REMOTE_HOSTS=new Set(["upload.wikimedia.org","yt3.ggpht.com","yt3.googleusercontent.com","static.wikia.nocookie.net","static.lolesports.com","images.loldle.net","lol.fandom.com"]);
const pendingPortraits=new Map();
function localPortrait(url){try{const u=new URL(url),base=new URL("./assets/portraits/",self.location.href);return u.origin===base.origin&&u.pathname.startsWith(base.pathname)&&/\.webp$/i.test(u.pathname)}catch{return false}}
function portraitURL(url){try{const u=new URL(url);return u.protocol==="https:"&&(localPortrait(url)||REMOTE_HOSTS.has(u.hostname))}catch{return false}}
async function remoteLimit(){try{const e=await navigator.storage?.estimate?.();if(e?.quota)return Math.max(0,Math.min(48,Math.floor(e.quota*.12/(7*1024*1024))))}catch{}return 24}
async function trimPortraitCache(cache,limit,reserve=0){const keys=await cache.keys();await Promise.all(keys.slice(0,Math.max(0,keys.length-limit+reserve)).map(k=>cache.delete(k)))}
self.addEventListener("message",event=>{const d=event.data;if(!d||!portraitURL(d.url)||!["RTG_PHOTO_OK","RTG_PHOTO_BAD"].includes(d.type))return;event.waitUntil((async()=>{try{const cache=await caches.open(localPortrait(d.url)?LOCAL_CACHE:PHOTO_CACHE);if(d.type==="RTG_PHOTO_BAD"){pendingPortraits.delete(d.url);await cache.delete(d.url);return}if(localPortrait(d.url))return;const p=pendingPortraits.get(d.url);pendingPortraits.delete(d.url);if(p&&Date.now()-p.at<20000){const limit=await remoteLimit();if(limit>0){await trimPortraitCache(cache,limit,1);await cache.put(d.url,p.response);await trimPortraitCache(cache,limit)}}}catch{}})())});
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
await Promise.all(keys.filter(k=>(k.startsWith('rtg-pwa-')&&k!==CACHE)||(k.startsWith("rtg-portraits-")&&k!==PHOTO_CACHE)||(k.startsWith("rtg-local-portraits-")&&k!==LOCAL_CACHE)).map(k=>caches.delete(k)));
await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
const req=event.request;
if(req.method!=='GET')return;
if(req.destination==="image"&&portraitURL(req.url)){
 event.respondWith((async()=>{
 const local=localPortrait(req.url);let cache;
 try{cache=await caches.open(local?LOCAL_CACHE:PHOTO_CACHE);const hit=await cache.match(req.url);if(hit)return hit}catch{}
 const res=await fetch(req);
 if(local){if(cache&&res.ok&&res.headers.get("content-type")?.startsWith("image/")){try{await trimPortraitCache(cache,LOCAL_LIMIT,1);await cache.put(req.url,res.clone())}catch{}}}
 else if(res.ok||res.type==="opaque"){try{for(const [k,v] of pendingPortraits)if(Date.now()-v.at>=20000)pendingPortraits.delete(k);if(pendingPortraits.size>=8)pendingPortraits.delete(pendingPortraits.keys().next().value);pendingPortraits.set(req.url,{at:Date.now(),response:res.clone()})}catch{}}
 return res;
 })());return;
}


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
