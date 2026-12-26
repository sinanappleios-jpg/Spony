// Shows notifications and opens the right page when one is pressed. Nothing is cached here.
addEventListener('install',()=>skipWaiting());
addEventListener('activate',e=>e.waitUntil(clients.claim()));
addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(registration.showNotification(d.title||'Spony',{body:d.body||'',tag:d.tag,dir:'auto',icon:'icon-192.png',badge:'icon-192.png',data:{go:d.go||'#notes'}}))});
addEventListener('notificationclick',e=>{e.notification.close();const go=e.notification.data?.go||'#notes';e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(async l=>{const w=l.find(c=>c.url.startsWith(registration.scope));if(w){await w.focus();w.postMessage({go})}else await clients.openWindow('./'+go)}))});
