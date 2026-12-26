import { Router } from 'express'; import { get, run, all } from '../db.js'; import { h, need, Err } from '../auth.js';
import { recordRun, summary, practice } from '../mastery.js'; import { COLLECTION, FREE_AVATARS } from '../../shared/vocab.js'; import { liveFor } from './live.js';
export const r = Router(); r.use(need('student'));
export function state(id) {
  const s = summary(id), st = get('SELECT collection FROM students WHERE id=?', id);
  return { ...s, history:undefined, parents:undefined, collection:JSON.parse(st.collection), progress:Object.fromEntries(all('SELECT activity_id,stars,completions FROM student_progress WHERE student_id=?', id).map(p => [p.activity_id, p.stars])), practice:practice(id), live:liveFor(id) };
}
r.get('/state', h(req => state(req.user.id)));
r.post('/runs', h(req => {
  const out = []; for (const x of [].concat(req.body.runs || []).slice(0, 100)) try { out.push(recordRun(req.user.id, x, { via:'mandiri' })); } catch (e) { if (!e.status) throw e; out.push({ id:x?.id, error:e.message, code:e.code }); }
  return { results:out };
}));
// Huruf yang sudah dikenal di Negeri Abjad. Hanya bertambah, tidak pernah berkurang.
r.post('/abjad', h(req => { const id = req.user.id, lama = get('SELECT letters FROM student_letters WHERE student_id=?', id)?.letters || '', x = [...'abcdefghijklmnopqrstuvwxyz'].filter(l => (lama + String(req.body.huruf || '').slice(0, 60)).includes(l)).join(''); if (!get('SELECT consent_at FROM students WHERE id=?', id).consent_at) throw new Err(403, 'Menunggu persetujuan orang tua.', 'persetujuan'); run('INSERT INTO student_letters VALUES(?,?) ON CONFLICT DO UPDATE SET letters=excluded.letters', id, x); return { abjad:x }; }));
r.post('/buy', h(req => { const k = String(req.body.item), price = Object.hasOwn(COLLECTION, k) && COLLECTION[k]; if (!price) throw new Err(404, 'Karakter tidak ada.'); const st = get('SELECT coins,collection FROM students WHERE id=?', req.user.id), c = JSON.parse(st.collection); if (c.includes(k)) throw new Err(409, 'Sudah kamu miliki.'); if (st.coins < price) throw new Err(422, 'Koinmu belum cukup. Ayo belajar lagi!'); run('UPDATE students SET coins=coins-?,collection=? WHERE id=?', price, JSON.stringify([...c, k]), req.user.id); return { ok:1 }; }));
r.post('/avatar', h(req => { const k = String(req.body.avatar), c = JSON.parse(get('SELECT collection FROM students WHERE id=?', req.user.id).collection); if (![...FREE_AVATARS, ...c].includes(k)) throw new Err(403, 'Karakter belum dimiliki.'); run('UPDATE students SET avatar=? WHERE id=?', k, req.user.id); return { ok:1 }; }));
