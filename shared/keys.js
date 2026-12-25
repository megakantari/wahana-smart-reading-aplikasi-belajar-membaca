// Kunci audio: jenis:isi. Dipakai bersama oleh server, klien, dan generator audio.
import { LETTER_NAME, LETTER_WORD, VOWELS } from './vocab.js';
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
export function audioFile(key) {
  const i = key.indexOf(':'), kind = key.slice(0, i), v = key.slice(i + 1);
  const slug = v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
  return `${kind}-${slug}${kind === 'teks' ? '-' + hash(v) : ''}`;
}
// Teks yang benar-benar diucapkan untuk sebuah kunci.
export function spoken(key) {
  const i = key.indexOf(':'), kind = key.slice(0, i), v = key.slice(i + 1);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  if (kind === 'nama') return (LETTER_NAME[v] || v) + '.';
  if (kind === 'huruf') return `${LETTER_NAME[v]}... seperti ${LETTER_WORD[v]}.`;
  if (kind === 'bunyi') return VOWELS.includes(v) ? `${cap(v)}, ${v}, ${v}.` : VOWELS.map(o => v + o).map((s, n) => n ? s : cap(s)).join(', ') + '.';
  if (kind === 'suku' || kind === 'kata') return cap(v) + '.';
  return v;
}
export const kataKey = w => 'kata:' + w.toLowerCase().replace(/[^a-z-]/g, '');
