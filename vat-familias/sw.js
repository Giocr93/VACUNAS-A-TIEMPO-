const CACHE='vat-familias-beta-netlify-v1';
const ASSETS=[
  './','./index.html','./styles.css','./app.js','./manifest.webmanifest','./portada-familias.svg','./icon.svg','./icon-192.png','./icon-512.png',
  '../shared/vat-clinical-engine.js','./vendor/jsQR.js'
];

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE)
      .then(cache=>cache.addAll(ASSETS))
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;

  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;

  const isAppAsset=ASSETS.some(asset=>{
    const absolute=new URL(asset,self.location.href).href;
    return url.href===absolute || (asset==='./' && url.pathname.endsWith('/vat-familias/'));
  });
  if(!isAppAsset)return;

  event.respondWith(
    caches.match(request).then(cached=>{
      const network=fetch(request).then(response=>{
        if(response && response.ok){
          const copy=response.clone();
          caches.open(CACHE).then(cache=>cache.put(request,copy));
        }
        return response;
      }).catch(()=>cached);
      return cached||network;
    })
  );
});
