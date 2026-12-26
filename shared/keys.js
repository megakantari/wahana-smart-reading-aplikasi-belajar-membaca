// Kunci audio "jenis:isi". Satu-satunya sumber untuk nama berkas, folder, teks yang diucapkan, dan siapa yang bicara.
// Susunan berkas: audio/<tokoh>/<kelompok>/<nama>.mp3 dan audio/efek/<nama>.mp3
import { LETTER_NAME, LETTER_WORD, VOWELS } from './vocab.js'; import { PARAGRAPHS, SENTENCES, STORIES, WAWA, HITUNG, BUKU } from './texts.js';
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
const split = key => { const i = key.indexOf(':'); return [key.slice(0, i), key.slice(i + 1)]; };
const slugOf = v => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
const KALIMAT = new Set(SENTENCES.flat().map(s => s[0])), CERITA = new Set([...PARAGRAPHS.flat().flatMap(p => [...p.s, ...p.q.map(q => q[0])]), ...[...STORIES, ...BUKU].flatMap(s => [...s.pages.map(p => p[0]), ...s.q.map(q => q[0])])]);
export const GROUPS = { huruf:'Huruf A–Z', fonik:'Bunyi fonik', 'suku-kata':'Suku kata', kata:'Kosakata', kalimat:'Kalimat', cerita:'Cerita', angka:'Angka', operasi:'Operasi hitung', instruksi:'Instruksi belajar', 'umpan-balik':'Umpan balik', penghargaan:'Penghargaan' };
export function groupOf(key) { const [k, v] = split(key); return { nama:'huruf', huruf:'huruf', fonik:'fonik', bunyi:'fonik', suku:'suku-kata', kata:'kata', angka:'angka', hitung:'operasi', umpan:'umpan-balik', hadiah:'penghargaan' }[k] || (KALIMAT.has(v) ? 'kalimat' : CERITA.has(v) ? 'cerita' : 'instruksi'); }
// Umpan balik dan penghargaan selalu diucapkan maskot; selebihnya oleh narator pilihan anak.
export const voiceOf = (key, narrator) => /^(umpan|hadiah):/.test(key) ? 'wawa' : narrator;
export function audioFile(key) { const [k, v] = split(key), s = slugOf(v); return groupOf(key) + '/' + ({ nama:'nama-', huruf:'contoh-', bunyi:'deret-' }[k] || '') + s + (k === 'teks' ? '-' + hash(v) : ''); }
const SATUAN = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
export const terbilang = n => n < 12 ? SATUAN[n] : n < 20 ? SATUAN[n - 10] + ' belas' : n < 100 ? SATUAN[Math.floor(n / 10)] + ' puluh' + (n % 10 ? ' ' + SATUAN[n % 10] : '') : 'seratus';
const cap = s => s[0].toUpperCase() + s.slice(1);
// Teks yang benar-benar diucapkan untuk sebuah kunci.
export function spoken(key) {
  const [kind, v] = split(key);
  if (kind === 'nama') return (LETTER_NAME[v] || v) + '.';
  if (kind === 'huruf') return `${LETTER_NAME[v]}... seperti ${LETTER_WORD[v]}.`;
  if (kind === 'fonik') return v === 'e2' ? 'e (seperti pada emas)' : `/${v}/`;
  if (kind === 'bunyi') return VOWELS.map(o => v + o).map((s, n) => n ? s : cap(s)).join(', ') + '.';
  if (kind === 'suku' || kind === 'kata') return cap(v) + '.';
  if (kind === 'angka') return cap(terbilang(+v)) + '.';
  if (kind === 'hitung') return HITUNG[v] || v; if (kind === 'umpan' || kind === 'hadiah') return WAWA[key] || v;
  return v;
}
export const kataKey = w => 'kata:' + w.toLowerCase().replace(/[^a-z-]/g, '');
export const phonics = l => VOWELS.includes(l) ? ['fonik:' + l] : ['fonik:' + l, ...('qx'.includes(l) ? [] : ['bunyi:' + l])];
export const angka = n => 'angka:' + n;
export const FONIK = [...'abcdefghijklmnopqrstuvwxyz', 'e2'], WAWA_KEYS = Object.keys(WAWA);
export const EXTRA_KEYS = [...FONIK.map(l => 'fonik:' + l), ...Array.from({ length:101 }, (_, i) => 'angka:' + i), ...Object.keys(HITUNG).map(k => 'hitung:' + k)];
