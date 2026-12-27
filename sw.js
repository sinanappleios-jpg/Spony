// Shows notifications, opens the right page when one is pressed, and keeps pictures, sounds and clips on the phone so they open at once.
// The page and its scripts are never kept: they always come fresh. A kept file is refreshed in the background for the next visit.
const BOX='spony-files-1',KEEP=/\.(webp|png|jpg|mp3|mp4)$/;
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==BOX).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin||q.headers.has('range')||!KEEP.test(u.pathname))return;
 e.respondWith(caches.open(BOX).then(async c=>{const old=await c.match(q),net=fetch(q).then(r=>{if(r.status===200)c.put(q,r.clone());return r});if(old){e.waitUntil(net.catch(()=>{}));return old}return net}))});
addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(registration.showNotification(d.title||'Spony',{body:d.body||'',tag:d.tag,dir:'auto',icon:'icon-192.png',badge:'icon-192.png',data:{go:d.go||'#notes'}}))});
addEventListener('notificationclick',e=>{e.notification.close();const go=e.notification.data?.go||'#notes';e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(async l=>{const w=l.find(c=>c.url.startsWith(registration.scope));if(w){await w.focus();w.postMessage({go})}else await clients.openWindow('./'+go)}))});
