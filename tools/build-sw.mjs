// Menulis service worker berisi daftar berkas hasil build agar aplikasi bisa dibuka tanpa internet.
import fs from 'node:fs'; import crypto from 'node:crypto';
const files = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', ...fs.readdirSync('dist/assets').filter(f => !/\.woff$/.test(f)).map(f => '/assets/' + f)], v = crypto.createHash('sha1').update(files.join() + fs.readFileSync('dist/index.html')).digest('hex').slice(0, 10);
fs.rmSync('dist/audio', { recursive:true, force:true });
fs.writeFileSync('dist/sw.js', `const C='wsr-app-${v}',F=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('wsr-app-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api')||u.pathname.startsWith('/audio'))return;
if(e.request.mode==='navigate')return e.respondWith(fetch(e.request).then(r=>r.status<500?r:Promise.reject()).catch(()=>caches.match('/')));
e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});`);
console.log('service worker', v, files.length, 'berkas');
