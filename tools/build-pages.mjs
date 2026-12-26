// Melengkapi docs/ setelah vite: config.js (tidak pernah ditimpa), manifest, dan service worker untuk mode offline.
import fs from 'node:fs'; import crypto from 'node:crypto';
const D = 'docs/', html = fs.readdirSync(D).filter(f => f.endsWith('.html')), dipakai = new Set(html.flatMap(f => [...fs.readFileSync(D + f, 'utf8').matchAll(/assets\/([\w.-]+)/g)].map(m => m[1])));
for (let n = -1; n !== dipakai.size;) { n = dipakai.size; for (const f of [...dipakai]) if (/\.(js|css)$/.test(f)) for (const m of fs.readFileSync(D + 'assets/' + f, 'utf8').matchAll(/([\w.-]+-[\w-]{8}\.(?:js|css|woff2?|ttf|webp))/g)) if (fs.existsSync(D + 'assets/' + m[1])) dipakai.add(m[1]); }
for (const f of fs.readdirSync(D + 'assets')) if (!dipakai.has(f)) fs.unlinkSync(D + 'assets/' + f); // sisa build sebelumnya
for (const f of fs.readdirSync(D + 'audio', { recursive:true }).map(String)) if (f.endsWith('.mp3') && !fs.existsSync('client/public/audio/' + f)) fs.unlinkSync(D + 'audio/' + f); // suara yang sudah diganti nama
if (!fs.existsSync(D + 'config.js')) fs.writeFileSync(D + 'config.js', `// Tempel alamat Web App Google Apps Script (berakhiran /exec) di antara tanda kutip.\nwindow.WAHANA = {\n  API_URL: ''\n};\n`);
fs.writeFileSync(D + '.nojekyll', ''); const m = JSON.parse(fs.readFileSync('client/public/manifest.webmanifest', 'utf8')); Object.assign(m, { start_url:'./index.html', scope:'./', id:'./' }); m.icons?.forEach(i => { i.src = i.src.replace(/^\//, './'); }); m.shortcuts?.forEach(i => { i.url = './index.html'; }); fs.writeFileSync(D + 'manifest.webmanifest', JSON.stringify(m, null, 1));
const files = [...html, 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', ...[...dipakai].filter(f => !/\.woff$|^excel/.test(f)).sort().map(f => 'assets/' + f)].map(f => './' + f), v = crypto.createHash('sha1').update(files.join() + html.map(f => fs.readFileSync(D + f))).digest('hex').slice(0, 10);
fs.writeFileSync(D + 'sw.js', `const C='wsr-app-${v}',F=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('wsr-app-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.includes('/audio/'))return;
const simpanan=()=>caches.open(C).then(c=>c.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?c.match('./index.html'):undefined)));
if(e.request.mode==='navigate'||u.pathname.endsWith('/config.js'))return e.respondWith(fetch(e.request).then(r=>r.ok?r:Promise.reject()).catch(simpanan));
e.respondWith(simpanan().then(r=>r||fetch(e.request)));});
`);
console.log('docs siap:', html.length, 'halaman,', files.length, 'berkas untuk mode offline, versi', v);
