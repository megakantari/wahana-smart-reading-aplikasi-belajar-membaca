// Mesin audio: satu elemen <audio> dipakai ulang (syarat iPhone), cache offline, antrean kunci, dan efek suara.
import { audioFile, spoken } from '../../shared/keys.js'; import { fetchFile } from '#transport';
const CACHE = 'wsr-audio-1';
export const conf = { voice:'lala', volume:1, speed:1, sfx:true };
export const NARRATOR = { lala:'Kak Lala', bimo:'Kak Bimo' };
let overrides = {}, el, gain, ctx, turn = 0; const mem = new Map(), subs = new Set();
export const setAudioOverrides = o => { overrides = o || {}; };
export const onSpeak = f => (subs.add(f), () => subs.delete(f)); const emit = v => subs.forEach(f => f(v));
export function configure(s) { Object.assign(conf, s || {}); apply(); }
function apply() { if (!el) return; if (gain) gain.gain.value = conf.volume; else el.volume = conf.volume; el.defaultPlaybackRate = el.playbackRate = conf.speed; el.preservesPitch = true; }
function unlock() {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume();
  if (el) return; el = new Audio(); el.preload = 'auto';
  el.volume = .5; if (Math.abs(el.volume - .5) > .01) { gain = ctx.createGain(); ctx.createMediaElementSource(el).connect(gain); gain.connect(ctx.destination); } // iOS mengabaikan audio.volume
  el.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; el.play().catch(() => {}); apply();
}
['pointerdown', 'keydown', 'touchend'].forEach(t => window.addEventListener(t, unlock, { passive:true, capture:true }));
const urlOf = (key, voice = conf.voice) => overrides[voice + '|' + key] ? '/asset/' + overrides[voice + '|' + key] : `${import.meta.env.BASE_URL}audio/${voice}/${audioFile(key)}.mp3`;
async function blob(url) {
  const c = 'caches' in window ? await caches.open(CACHE).catch(() => null) : null, hit = await c?.match(url); if (hit) return hit.blob();
  if (url.startsWith('/asset/')) { const b = await fetchFile(url); c?.put(url, new Response(b)).catch(() => {}); return b; }
  const r = await fetch(url); if (!r.ok || !/audio/.test(r.headers.get('content-type') || '')) throw new Error('kosong'); c?.put(url, r.clone()).catch(() => {}); return r.blob();
}
async function src(key) { const u = urlOf(key); if (!mem.has(u)) { if (mem.size > 150) { const k = mem.keys().next().value; URL.revokeObjectURL(mem.get(k)); mem.delete(k); } mem.set(u, URL.createObjectURL(await blob(u))); } return mem.get(u); }
export const preload = keys => keys.filter(Boolean).forEach(k => src(k).catch(() => {}));
const playEl = u => new Promise(res => { el.onended = el.onerror = () => res(); el.src = u; apply(); el.play().catch(() => res('blokir')); });
// Hanya untuk teks baru yang belum punya rekaman
const device = t => new Promise(res => { if (!window.speechSynthesis) return res(); const s = new SpeechSynthesisUtterance(t); s.lang = 'id-ID'; s.pitch = conf.voice === 'lala' ? 1.6 : 1.35; s.rate = .85 * conf.speed; s.volume = conf.volume; s.onend = s.onerror = () => res(); speechSynthesis.speak(s); setTimeout(res, 9000); });
export function stop() { turn++; if (el) { el.pause(); el.onended = null; } window.speechSynthesis?.cancel(); emit(null); }
export async function say(keys, gap = 160) {
  stop(); const me = turn; unlock();
  for (const [i, k] of [].concat(keys || []).filter(Boolean).entries()) {
    if (me !== turn) return false; emit({ key:k, i }); let u; try { u = await src(k); } catch { /* belum ada rekaman */ } if (me !== turn) return false;
    const r = u ? await playEl(u) : await device(spoken(k)); if (r === 'blokir') { emit(null); return false; } if (me !== turn) return false; await new Promise(r => setTimeout(r, gap));
  }
  if (me === turn) emit(null); return true;
}
export async function downloadVoice(keys, onProgress) {
  let done = 0, fail = 0; const q = [...keys]; await Promise.all(Array.from({ length:6 }, async () => { while (q.length) { try { await blob(urlOf(q.pop())); } catch { fail++; } onProgress(++done, keys.length); } })); return fail;
}
export async function voiceCached(keys) { if (!('caches' in window)) return 0; const c = await caches.open(CACHE), have = new Set((await c.keys()).map(r => new URL(r.url).pathname)); return keys.filter(k => have.has(new URL(urlOf(k), location.href).pathname)).length; }
/* efek suara */
function tone(f, t, d, type = 'sine', v = .18) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; o.connect(g); g.connect(ctx.destination); const s = ctx.currentTime + t; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v * conf.volume, s + .012); g.gain.exponentialRampToValueAtTime(.0001, s + d); o.start(s); o.stop(s + d + .02); }
function clap(t, v) { const n = ctx.sampleRate * .05, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 7); const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 1100; f.Q.value = .8; g.gain.value = v * conf.volume; s.buffer = b; s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(ctx.currentTime + t); }
export const sfx = {
  ding() { if (go()) [660, 880, 1320].forEach((f, i) => tone(f, i * .08, .35)); }, pop() { if (go()) { tone(520, 0, .09, 'triangle', .3); tone(180, .02, .08, 'square', .06); } }, hmm() { if (go()) { tone(330, 0, .18, 'triangle', .12); tone(294, .14, .24, 'triangle', .12); } }, tap() { if (go()) tone(740, 0, .07, 'triangle', .1); },
  tepuk() { if (go()) for (let i = 0; i < 90; i++) clap(Math.random() * 1.9, .25 * (1 - i / 130)); }, hore() { if (go()) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .11, .5, 'triangle', .2)); sfx.tepuk(); } },
};
const go = () => conf.sfx && ctx && ctx.state === 'running';
