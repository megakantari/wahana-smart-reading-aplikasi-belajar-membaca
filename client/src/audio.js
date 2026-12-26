// Mesin audio Wahana. Dua jalur terpisah supaya tidak pernah bertumpuk:
//   narasi : satu elemen <audio> yang dipakai ulang (syarat iPhone). Ucapan baru menghentikan yang lama.
//   efek   : Web Audio, satu efek pada satu waktu. Efek besar menghentikan narasi, dan narasi menunggu efek selesai.
// Berkas: audio/<tokoh>/<kelompok>/<nama>.mp3, dengan versi per berkas di audio/daftar.json.
import { audioFile, spoken, voiceOf } from '../../shared/keys.js'; import { fetchFile } from '#transport';
const CACHE = 'wsr-audio-2', BASE = `${import.meta.env.BASE_URL}audio/`, LOKAL = 'wsr-suara', wait = ms => new Promise(r => setTimeout(r, ms));
export const conf = { voice:'lala', volume:1, speed:1, sfx:true, sfxVolume:.8, mute:false };
try { Object.assign(conf, JSON.parse(localStorage.getItem(LOKAL))); } catch { /* pengaturan bawaan */ }
export const NARRATOR = { lala:'Kak Lala', bimo:'Kak Bimo', wawa:'Wawa' };
let overrides = {}, el, gain, ctx, efek, turn = 0, selesai = null, bersuara = false; const mem = new Map(), subs = new Set(), confSubs = new Set();
export const setAudioOverrides = o => { overrides = o || {}; };
export const onSpeak = f => (subs.add(f), () => subs.delete(f)); const emit = v => subs.forEach(f => f(v));
export const onConf = f => (confSubs.add(f), () => confSubs.delete(f));
// Suara, volume narasi, dan kecepatan ikut akun; volume efek dan bisu ikut perangkat.
export function configure(s) { Object.assign(conf, s || {}, { voice:'lala' }); try { localStorage.setItem(LOKAL, JSON.stringify({ sfxVolume:conf.sfxVolume, mute:conf.mute })); } catch { /* mode privat */ } apply(); confSubs.forEach(f => f({ ...conf })); }
export const toggleMute = () => configure({ mute:!conf.mute });
function apply() {
  if (efek) efek.gain.value = conf.mute || !conf.sfx ? 0 : conf.sfxVolume; if (!el) return; const v = conf.mute ? 0 : conf.volume;
  if (gain) gain.gain.value = v; else el.volume = v; el.muted = conf.mute; el.defaultPlaybackRate = el.playbackRate = conf.speed; el.preservesPitch = el.webkitPreservesPitch = true;
}
function unlock() {
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); efek = ctx.createGain(); efek.connect(ctx.destination); Object.keys(EFEK).forEach(n => muatEfek(n).catch(() => {})); } if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (el) return; el = new Audio(); el.preload = 'auto';
  el.volume = .5; if (Math.abs(el.volume - .5) > .01) { gain = ctx.createGain(); ctx.createMediaElementSource(el).connect(gain); gain.connect(ctx.destination); } // iOS mengabaikan audio.volume
  el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; el.play().catch(() => {}); apply();
}
['pointerdown', 'keydown', 'touchend'].forEach(t => window.addEventListener(t, unlock, { passive:true, capture:true }));
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });

/* ---- berkas, versi, dan simpanan luring ---- */
const simpanan = () => 'caches' in window ? caches.open(CACHE).catch(() => null) : null;
if ('caches' in window) caches.delete('wsr-audio-1').catch(() => {});
let versi; const daftar = () => versi ||= (async () => { const c = await simpanan(), u = BASE + 'daftar.json'; try { const r = await fetch(u, { cache:'no-cache' }); if (!r.ok) throw 0; c?.put(u, r.clone()).catch(() => {}); return await r.json(); } catch { const r = await c?.match(u); if (r) return r.json(); versi = null; return {}; } })();
const LAMA = { 'bunyi:a':'fonik:a', 'bunyi:i':'fonik:i', 'bunyi:u':'fonik:u', 'bunyi:e':'fonik:e', 'bunyi:o':'fonik:o' };
async function urlOf(key) { key = LAMA[key] || key; const v = voiceOf(key, conf.voice), o = overrides[v + '|' + key]; if (o) return '/asset/' + o; return berkas(`${v}/${audioFile(key)}.mp3`); }
async function berkas(f) { const d = await daftar(); if (d[f]) return `${BASE}${f}?v=${d[f]}`; if (Object.keys(d).length) throw new Error('belum ada rekaman'); return BASE + f; }
async function blob(url) {
  const c = await simpanan(), hit = await c?.match(url); if (hit) return hit.blob(); let b;
  if (url.startsWith('/asset/')) b = await fetchFile(url); else { const r = await fetch(url); if (!r.ok || !/audio/.test(r.headers.get('content-type') || '')) throw new Error('kosong'); b = await r.blob(); }
  if (c) await c.delete(url, { ignoreSearch:true }).then(() => c.put(url, new Response(b, { headers:{ 'content-type':b.type || 'audio/mpeg' } }))).catch(() => {}); return b;
}
async function src(key) { const u = await urlOf(key); if (!mem.has(u)) { const b = URL.createObjectURL(await blob(u)); if (mem.size > 150) { const k = mem.keys().next().value; URL.revokeObjectURL(mem.get(k)); mem.delete(k); } mem.set(u, b); } return mem.get(u); }
export const preload = keys => keys.filter(Boolean).forEach(k => src(k).catch(() => {}));

/* ---- narasi ---- */
const playEl = u => new Promise(res => { const tutup = v => { if (selesai === tutup) { selesai = null; bersuara = false; el.onended = el.onerror = null; } res(v); }; selesai = tutup; el.onended = el.onerror = () => tutup(); el.src = u; apply(); bersuara = true; el.play().catch(e => tutup(e.name === 'NotAllowedError' ? 'blokir' : undefined)); });
// Suara perangkat hanya untuk kalimat baru yang belum direkam. Huruf, fonik, dan suku kata tidak pernah memakainya.
const device = key => new Promise(res => { if (!/^(teks|kata):/.test(key) || !window.speechSynthesis || conf.mute) return res(); const s = new SpeechSynthesisUtterance(spoken(key)); s.lang = 'id-ID'; s.pitch = conf.voice === 'lala' ? 1.3 : 1; s.rate = .85 * conf.speed; s.volume = conf.volume; const t = setTimeout(res, 9000); s.onend = s.onerror = () => { clearTimeout(t); res(); }; speechSynthesis.speak(s); });
export function stop() { turn++; if (el) { el.onended = el.onerror = null; el.pause(); } selesai?.('henti'); window.speechSynthesis?.cancel(); emit(null); }
export async function say(keys, gap = 160) {
  stop(); const me = turn; unlock();
  for (const [i, k] of [].concat(keys || []).filter(Boolean).entries()) {
    let u; try { u = await Promise.race([src(k), wait(8000).then(() => { throw new Error('lambat'); })]); } catch { /* belum ada rekaman atau tidak terjangkau */ }
    while (me === turn && Date.now() < jedaSampai) await wait(Math.min(120, jedaSampai - Date.now() + 5)); if (me !== turn) return false;
    emit({ key:k, i, voice:voiceOf(k, conf.voice) }); const r = u ? await playEl(u) : await device(k);
    if (me !== turn) return false; if (r === 'blokir') { emit(null); return false; } await wait(gap); if (me !== turn) return false;
  }
  emit(null); return true;
}

/* ---- efek: [nama berkas, narasi menunggu berapa ms, efek besar?] ---- */
const EFEK = { tap:['button-click', 0], pop:['pop', 90], ding:['ding', 260], benar:['correct-answer', 620, 1], salah:['try-again', 480, 1], bintang:['star-reward', 900, 1], level:['level-up', 1500, 1], selesai:['lesson-completed', 2050, 1], lencana:['achievement-unlocked', 1600, 1] };
let jedaSampai = 0, kini = null; const suara = new Map();
function muatEfek(n) { if (!suara.has(n)) suara.set(n, berkas(`efek/${EFEK[n][0]}.mp3`).then(blob).then(b => b.arrayBuffer()).then(a => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).catch(e => { suara.delete(n); throw e; })); return suara.get(n); }
const mainkan = n => () => {
  if (!ctx || !conf.sfx || conf.mute || !conf.sfxVolume) return; const [, tunggu, besar] = EFEK[n], t = Date.now(); if (kini && kini.n === n && t - kini.t < 60) return; if (kini?.besar && !besar && t < kini.akhir) return; // bunyi tombol tidak memotong perayaan
  if (besar && bersuara) stop(); jedaSampai = Math.max(jedaSampai, t + tunggu); const ini = kini = { n, t, besar, akhir:t + tunggu, lama:kini };
  muatEfek(n).then(buf => {
    if (kini !== ini || Date.now() - t > 400) return; const l = ini.lama; ini.lama = null; if (l?.s) { l.g.gain.setTargetAtTime(0, ctx.currentTime, .015); l.s.stop(ctx.currentTime + .08); }
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; g.gain.value = bersuara ? .45 : 1; s.connect(g); g.connect(efek); s.start(); Object.assign(ini, { s, g });
  }).catch(() => {});
};
export const sfx = Object.fromEntries(Object.keys(EFEK).map(n => [n, mainkan(n)]));
// Perayaan berurutan: [[efek, ucapan], …]. Berhenti bila anak berpindah layar.
export async function rayakan(urutan) { for (const [e, k] of urutan) { sfx[e]?.(); if (!(await say(k, 260))) return; } }

/* ---- belajar tanpa internet ---- */
const semua = async keys => [...(await Promise.all(keys.map(k => urlOf(k).catch(() => null)))), ...(await Promise.all(Object.values(EFEK).map(([n]) => berkas(`efek/${n}.mp3`).catch(() => null))))].filter(Boolean);
export async function downloadVoice(keys, onProgress) { let done = 0, fail = 0; const q = await semua(keys), n = q.length; await Promise.all(Array.from({ length:6 }, async () => { while (q.length) { try { await blob(q.pop()); } catch { fail++; } onProgress(++done, n); } })); return fail; }
export async function voiceCached(keys) { const c = await simpanan(); if (!c) return 0; const have = new Set((await c.keys()).map(r => r.url)), u = await semua(keys); return Math.max(0, keys.length - u.filter(x => !have.has(new URL(x, location.href).href)).length); }
