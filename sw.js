const V='wr-v2',ASSETS=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(V).then(c=>c.addAll(ASSETS)).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('wr-v')&&x!=V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!='GET'||new URL(r.url).origin!=location.origin)return;
 e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html'))))});
/* weekly reminder (Periodic Background Sync, Chrome/Android installed apps) */
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function mon(){const d=new Date();d.setDate(d.getDate()-(d.getDay()+6)%7);return iso(d)}
async function check(){const c=await caches.open('wr-state'),r=await c.match('state.json');if(!r)return;const s=await r.json(),d=new Date(),dy=d.getDay();
 if(!(dy>=s.day||dy==0))return;const stale=s.wk!=mon();if(!stale&&!s.left)return;
 const k=d.toDateString(),l=await c.match('last');if(l&&await l.text()==k)return;await c.put('last',new Response(k));
 return self.registration.showNotification('Weekly Report',{body:stale?'Time to fill and send this week\'s report.':s.left+' class(es) have not sent this week\'s report.',icon:'icon-192.png',badge:'icon-192.png',tag:'wr-due',data:{url:'./'}})}
self.addEventListener('periodicsync',e=>{if(e.tag=='wr-check')e.waitUntil(check())});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l.length?l[0].focus():clients.openWindow('./')))});
