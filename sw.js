// Copia locale dell'app: funziona offline. La versione cambia a ogni pubblicazione.
const V='aperture-9ca1e31ad7',CORE=["./", "chess.js", "motore.js", "book.json", "problemi.json", "manifest.webmanifest", "icon-192.png", "licenze.html", "qr.js", "fatta-b.webp", "fatta.webp", "mappa-0.webp", "mappa-1.webp", "mappa-2.webp", "mappa-3.webp", "mappa-4.webp", "mappa-5.webp", "ora-b.webp", "ora.webp", "pedone.webp"];
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('aperture-')&&x!==V&&x!=='aperture-motore').map(x=>caches.delete(x)))).then(()=>clients.claim()).then(()=>clients.matchAll({type:'window'})).then(c=>c.forEach(x=>x.url.includes('#dati=')&&x.navigate(x.url)))));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;
  const font=u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com';if(u.origin!==location.origin&&!font)return;
  if(e.request.mode==='navigate'&&!u.pathname.endsWith('.html')&&!u.pathname.endsWith('.txt'))return e.respondWith(caches.match('./').then(r=>r||fetch(e.request)));
  const store=font||u.pathname.includes('stockfish')?'aperture-motore':V;
  e.respondWith(caches.match(e.request,{ignoreSearch:!font}).then(r=>r||fetch(e.request).then(n=>{if(n.ok){const c=n.clone();caches.open(store).then(s=>s.put(e.request,c))}return n})))});
