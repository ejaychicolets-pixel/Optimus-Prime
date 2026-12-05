const V="jarvis-v17";
const SHELL=["./","index.html","device-control.js","workspace.js","finger-tutorial.js","wake.js","reminders.js",
"device-control.css","ui-upgrade.css","chrome-theme.css","hud-loader.css","reminders.css","wide-console.css","transform-theme.css",
"chrome-plane.png","optimus-face.jpg","ultron-face.webp","icons-sprite.webp","manifest.webmanifest",
"icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png",
"sfx.js","sounds/sfx-wake.wav","sounds/sfx-confirm.wav","sounds/sfx-notify.wav","sounds/sfx-thinking.wav","sounds/sfx-close.wav"];
const LIBS=["cdnjs.cloudflare.com","cdn.jsdelivr.net"];

self.addEventListener("install",e=>{
  // one missing file must not break the whole install
  e.waitUntil(caches.open(V).then(c=>Promise.allSettled(SHELL.map(u=>c.add(u)))).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});

const store=(r,n)=>{ if(n&&n.ok&&n.type!=="opaque"){const c=n.clone();caches.open(V).then(x=>x.put(r,c));} return n; };

self.addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=="GET"||r.headers.has("range"))return;
  if(LIBS.includes(u.hostname)){                       // libraries: cache first
    e.respondWith(caches.match(r).then(h=>h||fetch(r).then(n=>store(r,n))));return;
  }
  if(u.origin!==location.origin)return;                // AI and web lookups always go to the network
  if(r.mode==="navigate"){                             // pages: network first, offline falls back to the app
    e.respondWith(fetch(r).then(n=>store(r,n)).catch(()=>caches.match(r).then(h=>h||caches.match("index.html"))));return;
  }
  // everything else: instant from cache, refreshed in the background
  e.respondWith(caches.match(r).then(h=>{
    const net=fetch(r).then(n=>store(r,n)).catch(()=>h);
    return h||net;
  }));
});

// tapping a reminder notification brings the app to the front
self.addEventListener("notificationclick",e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:"window",includeUncontrolled:true}).then(cs=>{
    for(const c of cs){ if("focus" in c) return c.focus(); }
    return self.clients.openWindow("./index.html");
  }));
});
