// Penghubung ke server Node (server/index.js): alamat /api di domain yang sama.
export async function request(path, { method = 'GET', body, form } = {}) {
  const res = await fetch('/api' + path, { method, headers:{ 'x-wsr':'1', ...(body ? { 'Content-Type':'application/json' } : {}) }, body:form || (body ? JSON.stringify(body) : undefined), credentials:'same-origin' });
  return { status:res.status, data:await res.json().catch(() => null) };
}
export const useFile = path => path ? '/api' + path : null;
export const fetchFile = async path => { const r = await fetch('/api' + path); if (!r.ok) throw new Error('kosong'); return r.blob(); };
export const fileHref = path => '/api' + path;
export const openFile = path => window.open('/api' + path, '_blank');
export const openPage = path => window.open(path, '_blank');
export const appUrl = () => location.origin;
export const SETUP_HINT = 'Kode penyiapan tampil di log server.';
export function connectLive(id, on) {
  const s = new EventSource(`/api/live/${id}/stream`); for (const k of ['state', 'answer', 'done']) s.addEventListener(k, e => on[k](JSON.parse(e.data)));
  s.addEventListener('end', () => { on.end(); s.close(); }); s.onerror = () => on.ok(false); s.onopen = () => on.ok(true); return () => s.close();
}
