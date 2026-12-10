/* RTG app shell. Never cache or alter browser save data. Network-first navigation prevents stale releases. */
const CACHE='rtg-pwa-0618-v1';
const PHOTO_CACHE="rtg-portraits-v1", PHOTO_LIMIT=32, LOCAL_LIMIT=200;
const pendingPortraits=new Map();
function portraitURL(url){try{const u=new URL(url);return u.protocol==="https:"&&((u.origin===self.location.origin&&u.pathname.startsWith(new URL("./assets/portraits/",self.location.href).pathname)&&/\.webp$/i.test(u.pathname))||["upload.wikimedia.org","yt3.ggpht.com","yt3.googleusercontent.com","static.wikia.nocookie.net","static.lolesports.com","images.loldle.net"].includes(u.hostname))}catch{return false}}
async function trimPortraitCache(cache){const keys=await cache.keys(),local=keys.filter(k=>new URL(k.url).origin===self.location.origin),remote=keys.filter(k=>new URL(k.url).origin!==self.location.origin);await Promise.all([...local.slice(0,Math.max(0,local.length-LOCAL_LIMIT)),...remote.slice(0,Math.max(0,remote.length-PHOTO_LIMIT))].map(k=>cache.delete(k)))}
self.addEventListener("message",event=>{const d=event.data;if(!d||!portraitURL(d.url)||!["RTG_PHOTO_OK","RTG_PHOTO_BAD"].includes(d.type))return;event.waitUntil((async()=>{try{const cache=await caches.open(PHOTO_CACHE);if(d.type==="RTG_PHOTO_BAD"){pendingPortraits.delete(d.url);await cache.delete(d.url);return}const p=pendingPortraits.get(d.url);pendingPortraits.delete(d.url);if(p&&Date.now()-p.at<20000){await cache.put(d.url,p.response);await trimPortraitCache(cache)}}catch{}})())});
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
if(req.destination==="image"&&portraitURL(req.url)&&req.mode==="no-cors"){event.respondWith((async()=>{let cache;try{cache=await caches.open(PHOTO_CACHE);const hit=await cache.match(req.url);if(hit)return hit}catch{}const res=await fetch(req);if(res.ok||res.type==="opaque"){try{if(pendingPortraits.size>=16)pendingPortraits.delete(pendingPortraits.keys().next().value);pendingPortraits.set(req.url,{at:Date.now(),response:res.clone()})}catch{}}return res})());return;}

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
