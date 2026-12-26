// Klien API + penyimpanan offline. Data privat ada di cache 'wsr-private' dan dihapus saat keluar.
import { request, openFile } from '#transport';
const PRIV = 'wsr-private';
export class ApiError extends Error { constructor(m, s, c, f) { super(m); this.status = s; this.code = c; this.fields = f; } }
const listeners = new Set(); export const onAuth = f => (listeners.add(f), () => listeners.delete(f));
// Kartu tertutup (memori) diganti menjodohkan. Diubah di sini agar data lama di server tetap berlaku.
const LAMA = 'Kartu Ajaib', BARU = 'Jodohkan Kartu';
function jodohkan(x) {
  if (!x || typeof x !== 'object') return x;
  for (const k in x) if (x[k] === LAMA) x[k] = BARU; else jodohkan(x[k]);
  if (x.type === 'memori' && x.questions?.length) for (const q of x.questions) if (q.kind === 'memori') {
    const b = q.pairs[0].b, t = b.t ? 'Cari dua suku kata yang sama.' : q.pairs[0].say.startsWith('huruf:') ? 'Pasangkan huruf dengan gambarnya.' : 'Pasangkan kata dengan gambarnya.';
    if (x.instruction === 'Buka dua kartu yang sama.') x.instruction = t; q.kind = 'cocok'; q.say = ['teks:' + t];
  }
  return x;
}
export async function api(path, { method = 'GET', body, form } = {}) {
  let res;
  try { res = await request(path, { method, body, form }); }
  catch { throw new ApiError('Tidak ada koneksi internet.', 0); }
  const d = res.data;
  if (res.status < 200 || res.status >= 300) { if (res.status === 401 && path !== '/login' && path !== '/me') listeners.forEach(f => f()); throw new ApiError(d?.error || (res.status >= 502 ? 'Server sedang tidak tersambung.' : 'Terjadi gangguan.'), res.status >= 502 ? 0 : res.status, d?.code, d?.fields); }
  if (d === null) throw new ApiError('Tidak ada koneksi internet.', 0);
  return jodohkan(d);
}
export const post = (p, body = {}) => api(p, { method:'POST', body }), put = (p, body = {}) => api(p, { method:'PUT', body }), del = (p, body = {}) => api(p, { method:'DELETE', body });
export async function cached(path) {
  const c = 'caches' in window ? await caches.open(PRIV) : null;
  try { const d = await api(path); await c?.put('/_c' + path, new Response(JSON.stringify(d))).catch(() => {}); return d; }
  catch (e) { if (e.status !== 0) throw e; const r = await c?.match('/_c' + path); if (r) return { ...jodohkan(await r.json()), offline:true }; throw e; }
}
export const clearPrivate = async () => { if ('caches' in window) await caches.delete(PRIV); };
// Antrean hasil belajar: disimpan dulu di perangkat, dikirim saat tersambung. Server menolak duplikat lewat id.
const key = id => 'wsr-outbox-' + id;
export const outbox = id => { try { return JSON.parse(localStorage.getItem(key(id)) || '[]'); } catch { return []; } };
export function enqueue(id, run) { localStorage.setItem(key(id), JSON.stringify([...outbox(id), run])); }
let busy = null;
export function flush(id) {
  return busy ||= (async () => { const q = outbox(id); if (!q.length) return []; const { results } = await post('/student/runs', { runs:q }); const ids = new Set(results.map(r => r.id)); localStorage.setItem(key(id), JSON.stringify(outbox(id).filter(r => !ids.has(r.id)))); return results; })().finally(() => { busy = null; });
}
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
export const open = openFile;
export const fmt = (d, o = { day:'numeric', month:'short', year:'numeric' }) => d ? new Intl.DateTimeFormat('id-ID', String(d).length === 10 ? { ...o, timeZone:'UTC' } : o).format(new Date(d)) : '-';
export const fmtTime = d => fmt(d, { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
export const ago = d => { if (!d) return 'Belum pernah'; const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 1 ? 'Baru saja' : m < 60 ? `${m} menit lalu` : m < 1440 ? `${Math.floor(m / 60)} jam lalu` : m < 10080 ? `${Math.floor(m / 1440)} hari lalu` : fmt(d); };
