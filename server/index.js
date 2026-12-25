import express from 'express'; import compression from 'compression'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const { db, backup, run, now } = await import('./db.js'); const { loadUser } = await import('./auth.js'); const { r: common, SETUP, hasAdmin, createAdmin } = await import('./routes/common.js');
const mods = await Promise.all(['student', 'live', 'tutor', 'parent', 'admin'].map(n => import(`./routes/${n}.js`)));
const app = express(); app.disable('x-powered-by'); if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.use((req, res, next) => { res.set({ 'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY', 'Referrer-Policy':'same-origin', 'Permissions-Policy':'camera=(self), microphone=(self), geolocation=()', 'Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'" }); if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000'); next(); });
app.use(compression({ filter:(req, res) => !req.path.endsWith('/stream') && compression.filter(req, res) })); app.use(express.json({ limit:'2mb' })); app.use(loadUser);
app.get('/healthz', (_q, s) => s.json({ ok:!!db.prepare('SELECT 1').get() }));
app.use('/api', (_q, s, n) => { s.set('Cache-Control', 'no-store'); n(); });
['student', 'live', 'tutor', 'parent', 'admin'].forEach((n, i) => app.use('/api/' + n, mods[i].r)); app.use('/api', common);
app.use('/api', (_q, s) => s.status(404).json({ error:'Alamat tidak ditemukan.' }));
app.use('/audio', express.static('client/public/audio', { maxAge:'30d', fallthrough:false }));
if (fs.existsSync('dist')) { app.use(express.static('dist', { index:false, setHeaders:(s, f) => s.setHeader('Cache-Control', /assets\//.test(f) ? 'public,max-age=31536000,immutable' : 'no-cache') })); app.use((req, s, n) => req.method === 'GET' && !path.extname(req.path) ? s.set('Cache-Control', 'no-cache').sendFile(path.resolve('dist/index.html')) : n()); }
app.use((e, _q, s, _n) => { const big = e.code === 'LIMIT_FILE_SIZE', st = big ? 413 : e.status || 500; if (st >= 500) console.error(e); if (!s.headersSent) s.status(st).json({ error:big ? 'Ukuran berkas maksimal 8 MB.' : st >= 500 ? 'Terjadi gangguan di server. Coba lagi.' : e.message, code:e.code, fields:e.fields }); });
if (!hasAdmin() && process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD?.length >= 8) { await createAdmin({ name:process.env.ADMIN_NAME || 'Admin Pusat', username:process.env.ADMIN_USERNAME, password:process.env.ADMIN_PASSWORD }); console.log('Admin pusat dibuat dari variabel lingkungan.'); }
const port = Number(process.env.PORT) || 3000; app.listen(port, () => { console.log(`Wahana Smart Reading berjalan di http://localhost:${port}`); if (!hasAdmin()) console.log(`\n  Aplikasi belum disiapkan. Buka alamat di atas, lalu masukkan KODE PENYIAPAN: ${SETUP.code}\n`); });
const daily = () => backup().catch(e => console.error('Cadangan gagal', e)); setTimeout(daily, 60e3).unref(); setInterval(daily, 864e5).unref(); setInterval(() => run('DELETE FROM sessions WHERE expires_at<?', now()), 36e5).unref();
