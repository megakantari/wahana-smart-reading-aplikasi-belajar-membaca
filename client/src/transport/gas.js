// Penghubung ke Google Apps Script (apps-script/Kode.gs). Alamatnya diisi di config.js.
import { useEffect, useState } from 'react'; import { PROGRAM, allAudioKeys } from '../../../shared/curriculum.js'; import { VOCAB } from '../../../shared/vocab.js'; import { WAWA_KEYS, spoken } from '../../../shared/keys.js';
const url = () => String(window.WAHANA?.API_URL || '').trim(), TOKEN = 'wsr-token', sleep = ms => new Promise(r => setTimeout(r, ms));
export const configured = () => /^https?:\/\//.test(url());
export const hasToken = () => !!localStorage.getItem(TOKEN);

/* Isi soal bawaan ada di aplikasi; server cukup mengirim nomornya. */
let index; const soal = () => { if (!index) { index = { act:new Map(), q:new Map() }; let a = 0, n = 0; for (const d of PROGRAM) for (const x of d.activities) index.act.set(++a, x.questions.map(q => { const y = { ...q, id:++n }; index.q.set(n, y); return y; })); } return index; };
const isi = q => typeof q === 'number' ? soal().q.get(q) : q;
let suara; const kunciSuara = () => suara ||= allAudioKeys().sort();
function lengkapi(path, d) {
  const [p, qs = ''] = path.split('?'), Q = new URLSearchParams(qs);
  if (p === '/content') { for (const x of d.days) for (const a of x.activities) a.questions = a.questions === 0 ? soal().act.get(a.id) : a.questions; return d; }
  if (p === '/student/state') { d.practice.questions = d.practice.questions.map(isi); return d; }
  if (p === '/tutor/placement') return d.map(t => ({ ...t, questions:t.questions.map(isi) }));
  if (/^\/students\/\d+\/runs\/.+/.test(p)) return d.map(({ soal:s, ...a }) => { const q = isi(s); return { ...a, prompt:q?.prompt?.text, ask:q?.prompt?.ask }; });
  if (/^\/admin\/activities\/\d+\/questions$/.test(p)) return d.map(({ soal:s, ...q }) => ({ ...q, payload:isi(s) }));
  if (p === '/admin/images') { const f = Object.fromEntries(d.map(g => [g.key, g.file])); return Object.keys(VOCAB).sort().map(key => ({ key, file:f[key] || null })); }
  if (p === '/admin/audio') {
    const voice = ['bimo', 'wawa'].includes(Q.get('voice')) ? Q.get('voice') : 'lala', cari = (Q.get('q') || '').toLowerCase(), kind = Q.get('kind') || '', ganti = new Map(d.filter(a => a.voice === voice).map(a => [a.key, a])), ada = new Set(voice === 'wawa' ? WAWA_KEYS : kunciSuara());
    let rows = [...new Set([...ada, ...ganti.keys()])].map(key => { const g = ganti.get(key); return { id:encodeURIComponent(voice + '|' + key), key, voice, text:spoken(key), file:g?.file || null, source:g?.file ? 'rekaman' : ada.has(key) ? 'bawaan' : 'belum', ready:!!g?.file || ada.has(key) }; }).filter(a => (!kind || a.key.startsWith(kind + ':')) && (!cari || a.text.toLowerCase().includes(cari) || a.key.toLowerCase().includes(cari)));
    const missing = rows.filter(a => !a.ready); return { total:rows.length, missing:missing.length, rows:(Q.get('missing') ? missing : rows).slice(0, 100) };
  }
  return d;
}
const b64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(file); });
async function kirim(paket) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 60000);
  try { const r = await fetch(url(), { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' }, body:JSON.stringify(paket), signal:c.signal }); return JSON.parse(await r.text()); } finally { clearTimeout(t); }
}
async function kirimUlang(paket, baca) { // Google kadang menjawab gagal sesaat; permintaan baca aman diulang
  for (let i = 0; ; i++) try { const r = await kirim(paket); if (typeof r?.s !== 'number') throw new Error('bukan jawaban server'); return r; } catch (e) { if (!baca || i > 1 || !navigator.onLine) throw e; await sleep(700 * (i + 1)); }
}
async function mentah(path, { method = 'GET', body, form } = {}) {
  if (!configured()) return { status:500, data:{ error:'Alamat server belum diisi di config.js.' } };
  let b = body; if (form) { b = {}; for (const [k, v] of form.entries()) { if (v instanceof Blob) { if (v.size > 8 * 1048576) return { status:413, data:{ error:'Ukuran berkas maksimal 8 MB.' } }; b._file = { name:v.name, b64:await b64(v) }; } else b[k] = v; } }
  const token = localStorage.getItem(TOKEN) || '', r = await kirimUlang({ m:method, p:path, b, t:token }, method === 'GET'); let d = r.d;
  if (r.s === 401 && path !== '/login' && localStorage.getItem(TOKEN) === token) localStorage.removeItem(TOKEN);
  if (r.s === 200 && d?.token) { const { token:t, ...x } = d; localStorage.setItem(TOKEN, t); d = x; }
  if (r.s === 200 && path === '/logout') localStorage.removeItem(TOKEN);
  return { status:r.s, data:r.s === 200 && method === 'GET' ? lengkapi(path, d) : d };
}

/* ---- Mengajar bersama. Tab di komputer yang sama (proyektor) diberi tahu langsung; perangkat lain lewat pengecekan berkala. ---- */
const live = new Map(), JEDA = 2500;
function kanal(id) {
  id = String(id); let k = live.get(id); if (k) return k; const bc = 'BroadcastChannel' in window ? new BroadcastChannel('wsr-live-' + id) : null;
  k = { bc, dengar:new Set(), antre:Promise.resolve(), sendiri:0, lain:0, lainSampai:0, terakhir:0 }; live.set(id, k);
  const siar = m => { for (const f of k.dengar) f(m); }; k.kirim = m => { siar(m); bc?.postMessage(m); };
  if (bc) bc.onmessage = ({ data:m }) => { if (m.sibuk) { k.lain = Math.max(0, k.lain + m.sibuk); k.lainSampai = Date.now() + 30000; if (m.sibuk < 0) k.terakhir = Date.now(); } else siar(m); };
  k.sibuk = () => k.sendiri > 0 || (k.lain > 0 && Date.now() < k.lainSampai); return k;
}
// Perubahan dikirim berurutan supaya jawaban tidak mendahului pergantian soal.
function lewatAntrean(id, path, o) {
  const k = kanal(id), m = path.split('/')[3]; k.sendiri++;
  if (m === 'state') k.kirim({ jenis:'state', data:o.body }); if (m === 'answer' && o.body.student_id) k.kirim({ jenis:'answer', data:o.body });
  const tugas = async () => { for (let i = 0; i < 100 && k.lain > 0 && Date.now() < k.lainSampai; i++) await sleep(100); k.bc?.postMessage({ sibuk:1 }); try { return await mentah(path, o); } finally { k.sendiri--; k.terakhir = Date.now(); k.bc?.postMessage({ sibuk:-1 }); } };
  const p = k.antre.then(tugas, tugas); k.antre = p.catch(() => {}); return p;
}
export const request = (path, o = {}) => { const m = /^\/live\/(\d+)\/(state|answer|finish-activity)$/.exec(path); return m && o.method && o.method !== 'GET' ? lewatAntrean(m[1], path, o) : mentah(path, o); };
export function connectLive(id, on) {
  const k = kanal(id), f = m => on[m.jenis](m.data); let hidup = true, seq = 0, akhir = ''; k.dengar.add(f);
  (async () => {
    while (hidup) {
      const mulai = Date.now();
      try {
        const { status, data:d } = await mentah(`/live/${id}/poll?sejak=${seq}`); if (!hidup) return;
        if (status === 200) { on.ok(true); seq = d.seq; const s = JSON.stringify(d.state); if (!k.sibuk() && k.terakhir < mulai) { if (s !== akhir) on.state(d.state); akhir = s; } else akhir = ''; for (const [, jenis, data] of d.ev) if (jenis !== 'end') on[jenis](data); if (d.ended) { on.end(); return; } }
        else if (status === 404 || status === 401) { on.end(); return; } else on.ok(false);
      } catch { if (hidup) on.ok(false); }
      await sleep(JEDA);
    }
  })();
  return () => { hidup = false; k.dengar.delete(f); };
}

/* ---- foto, rekaman, dan laporan ---- */
export async function fetchFile(path) { const { status, data:d } = await request(path); if (status !== 200) throw new Error('kosong'); return new Blob([Uint8Array.from(atob(d.b64), c => c.charCodeAt(0))], { type:d.mime }); }
const gambar = new Map(), alamat = path => { if (!gambar.has(path)) gambar.set(path, fetchFile(path).then(b => URL.createObjectURL(b)).catch(e => { gambar.delete(path); throw e; })); return gambar.get(path); };
export function useFile(path) { const [u, setU] = useState(null); useEffect(() => { let ada = true; setU(null); if (path) alamat(path).then(x => ada && setU(x), () => {}); return () => { ada = false; }; }, [path]); return u; }
export function fileHref(path) { const m = /^\/students\/(\d+)\/(report|certificate)\.pdf(?:\?fase=(\d+))?$/.exec(path); return m ? (m[2] === 'report' ? 'laporan' : 'sertifikat') + `.html?siswa=${m[1]}${m[3] ? '&fase=' + m[3] : ''}` : null; }
export async function openFile(path) {
  const h = fileHref(path); if (h) return window.open(h, '_blank'); if (path === '/admin/report.xlsx') { const { status, data } = await request('/admin/report'); if (status !== 200) throw new Error(data.error); return (await import('./excel.js')).unduhExcel(data); }
  const w = window.open('about:blank', '_blank'), { status, data } = await request(path); if (status !== 200) { w?.close(); throw new Error(data.error); } if (w) w.location = data.url; else location.href = data.url;
}
export const PAGES = { student:'siswa.html', tutor:'tutor.html', parent:'orangtua.html', admin:'admin.html' };
export const pageOf = p => p.startsWith('/tutor/proyektor/') ? 'proyektor.html' : p.startsWith('/main') ? PAGES.student : p.startsWith('/tutor') ? PAGES.tutor : p.startsWith('/ortu') ? PAGES.parent : p.startsWith('/admin') ? PAGES.admin : 'index.html';
export const openPage = path => window.open(pageOf(path) + '#' + path, '_blank');
export const appUrl = () => new URL('.', location.href).href;
export const SETUP_HINT = 'Kode penyiapan tampil di log setelah menjalankan fungsi siapkan() di Apps Script.';
