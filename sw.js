const CACHE='casinha-1796508620000';
const SHELL=['./','index.html','config.js','shim.js','manifest.webmanifest','icon-192.png','icon-512.png','pdfjs/pdf.min.js','pdfjs/pdf.worker.min.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  if(r.mode==='navigate'){
    e.respondWith(caches.open(CACHE).then(async c=>{
      try{const res=await fetch(r,{cache:'no-cache'});if(res.ok)c.put('index.html',res.clone());return res}
      catch(err){return (await c.match(r,{ignoreSearch:true}))||c.match('index.html')}
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c=>{
    const hit=await c.match(r,{ignoreSearch:true});
    const net=fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}).catch(()=>hit||c.match('index.html'));
    return hit||net;
  }));
});
