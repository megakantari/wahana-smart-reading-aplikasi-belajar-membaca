// Klien API + penyimpanan offline. Data privat ada di cache 'wsr-private' dan dihapus saat keluar.
const PRIV = 'wsr-private';
export class ApiError extends Error { constructor(m, s, c, f) { super(m); this.status = s; this.code = c; this.fields = f; } }
const listeners = new Set(); export const onAuth = f => (listeners.add(f), () => listeners.delete(f));
export async function api(path, { method = 'GET', body, form } = {}) {
  let res;
  try { res = await fetch('/api' + path, { method, headers:{ 'x-wsr':'1', ...(body ? { 'Content-Type':'application/json' } : {}) }, body:form || (body ? JSON.stringify(body) : undefined), credentials:'same-origin' }); }
  catch { throw new ApiError('Tidak ada koneksi internet.', 0); }
  const d = await res.json().catch(() => null);
  if (!res.ok) { if (res.status === 401 && path !== '/login' && path !== '/me') listeners.forEach(f => f()); throw new ApiError(d?.error || (res.status >= 502 ? 'Server sedang tidak tersambung.' : 'Terjadi gangguan.'), res.status >= 502 ? 0 : res.status, d?.code, d?.fields); }
  if (d === null) throw new ApiError('Tidak ada koneksi internet.', 0);
  return d;
}
export const post = (p, body = {}) => api(p, { method:'POST', body }), put = (p, body = {}) => api(p, { method:'PUT', body }), del = (p, body = {}) => api(p, { method:'DELETE', body });
export async function cached(path) {
  const c = 'caches' in window ? await caches.open(PRIV) : null;
  try { const d = await api(path); await c?.put('/_c' + path, new Response(JSON.stringify(d))).catch(() => {}); return d; }
  catch (e) { if (e.status !== 0) throw e; const r = await c?.match('/_c' + path); if (r) return { ...(await r.json()), offline:true }; throw e; }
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
export const open = (path) => window.open('/api' + path, '_blank');
export const fmt = (d, o = { day:'numeric', month:'short', year:'numeric' }) => d ? new Intl.DateTimeFormat('id-ID', String(d).length === 10 ? { ...o, timeZone:'UTC' } : o).format(new Date(d)) : '-';
export const fmtTime = d => fmt(d, { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
export const ago = d => { if (!d) return 'Belum pernah'; const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 1 ? 'Baru saja' : m < 60 ? `${m} menit lalu` : m < 1440 ? `${Math.floor(m / 60)} jam lalu` : m < 10080 ? `${Math.floor(m / 1440)} hari lalu` : fmt(d); };
