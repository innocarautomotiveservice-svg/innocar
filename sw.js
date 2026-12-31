// INNOCAR: guarda la app en el equipo para que abra sin internet.
const C='innocar-web-4.2.41';
const OCR='innocar-ocr-2'; // lectores de fotos (dos motores): pesan ~43 MB, se guarda una vez y no se borra al actualizar
const F=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./logo-innocar.png','./mejoras.css','./mejoras.js','./drive.js','./android-bridge.js','./web-puente.js','./lector.js','./vendor/html2canvas.min.js','./vendor/jspdf.umd.min.js','./vendor/qrcode.min.js','./cotizador.html'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x!==OCR).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
 if(/\/((?:pagina-)?cliente\.html|prototipo[0-9]*\.html|demo-[a-z-]*\.html|o\/)/.test(u.pathname))return; // la página del cliente siempre fresca
 if(/\/vendor\/ocr2?\//.test(u.pathname)){e.respondWith(caches.open(OCR).then(c=>c.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(x=>{if(x&&x.ok)c.put(e.request,x.clone());return x}))));return}
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>{const n=fetch(e.request).then(x=>{if(x&&x.ok){const y=x.clone();caches.open(C).then(c=>c.put(e.request,y))}return x}).catch(()=>r);return r||n}))});
