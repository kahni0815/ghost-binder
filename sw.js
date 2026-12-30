const CACHE="ghost-binder-v52";
const ASSETS=["./","./index.html","./styles.css","./app%202.js","./manifest.webmanifest"];
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  await cache.addAll(ASSETS);
  await self.skipWaiting();
 })());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener("fetch",event=>{
 if(event.request.method!=="GET"||!event.request.url.startsWith(self.location.origin))return;
 const url=new URL(event.request.url);
 const isAppFile=url.pathname.endsWith("/")||url.pathname.endsWith("index.html")||url.pathname.endsWith("app 2.js")||url.pathname.endsWith("styles.css");
 if(isAppFile){
  event.respondWith((async()=>{
   try{
    const response=await fetch(event.request,{cache:"no-store"});
    if(response.ok){const cache=await caches.open(CACHE);cache.put(event.request,response.clone());}
    return response;
   }catch(error){return (await caches.match(event.request))||Response.error();}
  })());
 }else{
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
 }
});