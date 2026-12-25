import { Router } from 'express'; import multer from 'multer'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path';
import { db, get, all, run, insert, now, settings, audit, MEDIA, tx, notify } from '../db.js';
import { h, need, own, login, startSession, endSession, hashPassword, checkPassword, valid, Err, canSee, tutorStudentIds , sessionHash } from '../auth.js';
import { summary, publicQuestion } from '../mastery.js'; import { studentPdf, certificatePdf } from '../reports.js';

export const r = Router();
export const SETUP = { code: process.env.SETUP_CODE || crypto.randomInt(1e5, 1e6).toString() };
export const PW = { req:1, min:8, max:200, label:'Kata sandi' };
export const USERNAME = { req:1, min:3, max:40, label:'Nama pengguna', re:/^[a-zA-Z0-9._@-]+$/, msg:'Nama pengguna hanya boleh huruf, angka, titik, garis bawah, atau strip.' };
export const hasAdmin = () => !!get("SELECT 1 FROM users WHERE role='admin'");
export async function createAdmin({ name, username, password, branch }) {
  const password_hash = await hashPassword(password); if (hasAdmin()) throw new Err(409, 'Aplikasi sudah disiapkan.');
  return tx(() => { if (!get('SELECT 1 FROM branches')) insert('branches', { name: branch || 'Cabang Utama' }); return insert('users', { role:'admin', name, username, password_hash, created_at:now() }); });
}
export const me = u => ({ id:u.id, role:u.role, name:u.name, username:u.username, phone:u.phone, email:u.email, branch_id:u.branch_id, branch:u.branch_id ? get('SELECT name FROM branches WHERE id=?', u.branch_id)?.name : null, must_change:!!u.must_change, settings:JSON.parse(u.settings), unread:get('SELECT COUNT(*) c FROM notifications WHERE user_id=? AND read_at IS NULL', u.id).c, org:settings().org_name });

let setupTries = 0;
r.get('/setup', h(() => ({ needed: !hasAdmin() })));
r.post('/setup', h(async (req, res) => {
  if (hasAdmin()) throw new Err(409, 'Aplikasi sudah disiapkan.');
  if (++setupTries > 20) throw new Err(429, 'Terlalu banyak percobaan. Mulai ulang server.');
  if (String(req.body.code) !== SETUP.code) throw new Err(403, 'Kode penyiapan salah. Lihat kode pada log server.');
  const v = valid(req.body, { name:['text', { req:1, label:'Nama' }], username:['text', USERNAME], password:['text', PW], branch:['text', { req:1, label:'Nama cabang' }] });
  const id = await createAdmin(v), u = get('SELECT * FROM users WHERE id=?', id); startSession(req, res, u); return me(u);
}));
r.post('/login', h(async (req, res) => { const u = await login(req, req.body.username, req.body.password); if (req.user) endSession(req, res); startSession(req, res, u); return me(u); }));
r.post('/logout', h((req, res) => { endSession(req, res); return { ok:1 }; }));
r.get('/me', h(req => { if (!req.user) throw new Err(401, 'Belum masuk.'); return me(req.user); }));
r.put('/me/password', h(async req => {
  if (!req.user) throw new Err(401, 'Silakan masuk dahulu.');
  const v = valid(req.body, { password:['text', { ...PW, label:'Kata sandi baru' }] });
  if (!(await checkPassword(String(req.body.old || '').slice(0, 200), req.user.password_hash))) throw new Err(422, 'Kata sandi lama salah.');
  if (v.password === req.body.old) throw new Err(422, 'Kata sandi baru harus berbeda.');
  run('UPDATE users SET password_hash=?,must_change=0 WHERE id=?', await hashPassword(v.password), req.user.id);
  run('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', req.user.id, sessionHash(req)); return { ok:1 };
}));
r.use(need());
r.put('/me/profile', h(req => { if (req.user.role === 'student') throw new Err(403, 'Minta bantuan orang tua, ya.'); const v = valid(req.body, { name:['text', { req:1, label:'Nama' }], phone:['text', { max:30 }], email:['text', { max:120, re:/^\S+@\S+\.\S+$/, msg:'Email tidak sah.' }] }); run('UPDATE users SET name=?,phone=?,email=? WHERE id=?', v.name, v.phone || '', v.email || '', req.user.id); return { ok:1 }; }));
export const audioSettings = b => ({ voice:b.voice === 'bimo' ? 'bimo' : 'lala', volume:Math.min(1, Math.max(0, Number(b.volume ?? 1))) || 0, speed:Math.min(1.25, Math.max(.6, Number(b.speed) || 1)), sfx:b.sfx !== false });
r.put('/me/settings', h(req => { const s = audioSettings(req.body); run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(s), req.user.id); return s; }));
r.get('/notifications', h(req => all('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 60', req.user.id)));
r.post('/notifications/read', h(req => { run('UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL', now(), req.user.id); return { ok:1 }; }));

r.get('/content', h(() => {
  const acts = all('SELECT * FROM learning_activities ORDER BY day_id,pos'), qs = all('SELECT * FROM questions ORDER BY activity_id,pos'), by = {};
  for (const q of qs) (by[q.activity_id] ||= []).push(publicQuestion(q));
  return { days:all('SELECT id AS day,phase,title,focus FROM learning_days').map(d => ({ ...d, activities:acts.filter(a => a.day_id === d.day && a.active).map(a => ({ id:a.id, day:d.day, type:a.type, title:a.title, instruction:a.instruction, questions:by[a.id] || [] })) })),
    audio:Object.fromEntries(all("SELECT key,voice,file FROM audio_assets WHERE source<>'bawaan' AND file IS NOT NULL").map(a => [a.voice + '|' + a.key, a.file])), images:Object.fromEntries(all('SELECT key,file FROM image_assets WHERE file IS NOT NULL').map(a => [a.key, a.file])) };
}));

/* ---- siswa: dipakai bersama admin, tutor, orang tua ---- */
r.get('/students/:sid/summary', own, h(req => summary(+req.params.sid)));
r.get('/students/:sid/runs', own, h(req => all(`SELECT r.id,r.day,r.via,r.finished_at,r.total,r.first_try,r.stars,r.ms,COALESCE(a.title,'Latihan Pintar') title,a.type FROM activity_runs r LEFT JOIN learning_activities a ON a.id=r.activity_id WHERE r.student_id=? AND r.finished_at IS NOT NULL ORDER BY r.finished_at DESC LIMIT 200`, req.params.sid)));
r.get('/students/:sid/runs/:id', own, h(req => all('SELECT n.id,n.item,n.skill,n.attempt,n.given,n.correct,n.hinted,n.ms,n.created_at,q.answer,q.kind,json_extract(q.payload,\'$.prompt.text\') prompt,json_extract(q.payload,\'$.prompt.ask\') ask FROM answers n JOIN questions q ON q.id=n.question_id WHERE n.student_id=? AND n.run_id=? ORDER BY n.id', req.params.sid, req.params.id)));
r.get('/students/:sid/notes', own, h(req => { if (req.user.role === 'student') throw new Err(403, 'Khusus orang tua dan tutor.'); return all(`SELECT n.*,u.name tutor FROM tutor_notes n LEFT JOIN users u ON u.id=n.tutor_id WHERE n.student_id=? ${req.user.role === 'parent' ? 'AND n.shared=1' : ''} ORDER BY n.id DESC`, req.params.sid); }));
r.get('/students/:sid/media', own, h(req => { if (req.user.role === 'student') throw new Err(403, 'Khusus orang tua dan tutor.'); return all(`SELECT m.id,m.caption,m.shared,m.created_at,u.name uploader FROM media m LEFT JOIN users u ON u.id=m.uploader_id WHERE m.student_id=? AND m.kind='dokumentasi' ${req.user.role === 'parent' ? 'AND m.shared=1' : ''} ORDER BY m.id DESC`, req.params.sid); }));
r.get('/students/:sid/schedules', own, h(req => all(`SELECT s.*,u.name tutor,c.name class_name,(SELECT a.status FROM meetings m JOIN attendance a ON a.meeting_id=m.id AND a.student_id=? WHERE m.schedule_id=s.id) attendance FROM schedules s JOIN users u ON u.id=s.tutor_id LEFT JOIN classes c ON c.id=s.class_id WHERE s.student_id=? OR s.class_id=(SELECT class_id FROM students WHERE id=?) ORDER BY s.date DESC,s.start_time LIMIT 100`, req.params.sid, req.params.sid, req.params.sid)));
r.get('/students/:sid/report.pdf', own, h((req, res) => { if (req.user.role === 'student') throw new Err(403, 'Khusus orang tua dan tutor.'); studentPdf(res, +req.params.sid, req.user.role === 'parent'); }));
r.get('/students/:sid/certificate.pdf', own, h((req, res) => certificatePdf(res, +req.params.sid, Number(req.query.fase) || 0)));
r.put('/students/:sid/audio', own, h(req => { const s = audioSettings(req.body); run('UPDATE users SET settings=? WHERE id=?', JSON.stringify(s), req.params.sid); return s; }));
r.get('/students/:sid/audio', own, h(req => ({ ...audioSettings({}), ...JSON.parse(get('SELECT settings FROM users WHERE id=?', req.params.sid).settings) })));

/* ---- berkas privat: isi diperiksa, disimpan di luar folder publik, dibuka lewat pemeriksaan akses ---- */
export const upload = multer({ storage:multer.memoryStorage(), limits:{ fileSize:8 * 1024 * 1024, files:1 } });
export function sniff(b) {
  const s = b.subarray(0, 12).toString('latin1');
  if (s.startsWith('\xff\xd8\xff')) return ['image/jpeg', 'jpg']; if (s.startsWith('\x89PNG')) return ['image/png', 'png']; if (s.startsWith('RIFF') && s.slice(8) === 'WEBP') return ['image/webp', 'webp'];
  if (s.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return ['audio/mpeg', 'mp3']; if (s.startsWith('RIFF') && s.slice(8) === 'WAVE') return ['audio/wav', 'wav'];
  if (s.slice(4, 8) === 'ftyp') return ['audio/mp4', 'm4a']; if (s.startsWith('\x1aE\xdf\xa3')) return ['audio/webm', 'webm']; if (s.startsWith('OggS')) return ['audio/ogg', 'ogg'];
  return null;
}
export function store(file, type) {
  if (!file) throw new Err(422, 'Pilih berkas dahulu.');
  const t = sniff(file.buffer); if (!t || !t[0].startsWith(type)) throw new Err(422, type === 'image' ? 'Berkas harus berupa foto JPG, PNG, atau WebP.' : 'Berkas harus berupa audio MP3, WAV, M4A, atau rekaman.');
  const name = `${crypto.randomUUID()}.${t[1]}`; fs.writeFileSync(path.join(MEDIA, name), file.buffer, { mode:0o600 }); return { file:name, mime:t[0] };
}
r.get('/media/:id', h((req, res) => {
  const m = get('SELECT * FROM media WHERE id=?', req.params.id), u = req.user;
  if (!m || !canSee(u, m.student_id) || (m.kind === 'dokumentasi' && (u.role === 'student' || (u.role === 'parent' && !m.shared)))) throw new Err(404, 'Berkas tidak ditemukan.');
  res.set({ 'Content-Type':m.mime, 'Cache-Control':'private, no-store' }); res.sendFile(path.join(MEDIA, m.file), { cacheControl:false });
}));
r.get('/asset/:file', h((req, res) => {
  const f = req.params.file; if (!get('SELECT 1 FROM audio_assets WHERE file=? UNION SELECT 1 FROM image_assets WHERE file=?', f, f)) throw new Err(404, 'Berkas tidak ditemukan.');
  res.sendFile(path.join(MEDIA, f), { maxAge:'30d', immutable:true });
}));
r.post('/students/:sid/photo', own, upload.single('file'), h(req => {
  if (!['admin', 'parent'].includes(req.user.role)) throw new Err(403, 'Tidak diizinkan.');
  if (!get('SELECT consent_photo c FROM students WHERE id=?', req.params.sid).c) throw new Err(403, 'Persetujuan foto dari orang tua belum diberikan.');
  const f = store(req.file, 'image'), id = insert('media', { student_id:+req.params.sid, uploader_id:req.user.id, kind:'foto', ...f, shared:1, created_at:now() }); run('UPDATE students SET photo_id=? WHERE id=?', id, req.params.sid); return { id };
}));

/* ---- pesan orang tua <-> tutor (siswa tidak punya akses) ---- */
const thread = req => {
  const sid = +req.params.sid, other = +req.params.other, u = req.user; if (!['parent', 'tutor'].includes(u.role)) throw new Err(403, 'Pesan hanya untuk orang tua dan tutor.');
  const [parent_id, tutor_id] = u.role === 'parent' ? [u.id, other] : [other, u.id];
  if (!get('SELECT 1 FROM student_parent WHERE student_id=? AND parent_id=?', sid, parent_id) || !tutorStudentIds(tutor_id).includes(sid)) throw new Err(404, 'Percakapan tidak ditemukan.');
  return { student_id:sid, parent_id, tutor_id };
};
r.get('/messages/:sid/:other', own, h(req => { const t = thread(req); run('UPDATE messages SET read_at=? WHERE student_id=? AND parent_id=? AND tutor_id=? AND sender_id<>? AND read_at IS NULL', now(), t.student_id, t.parent_id, t.tutor_id, req.user.id); return all('SELECT id,sender_id,body,created_at,read_at FROM messages WHERE student_id=? AND parent_id=? AND tutor_id=? ORDER BY id DESC LIMIT 200', t.student_id, t.parent_id, t.tutor_id).reverse(); }));
r.post('/messages/:sid/:other', own, h(req => { const t = thread(req), { body } = valid(req.body, { body:['text', { req:1, max:2000, label:'Pesan' }] }); insert('messages', { ...t, sender_id:req.user.id, body, created_at:now() }); notify(+req.params.other, `Pesan baru dari ${req.user.name}`, body.slice(0, 90), (req.user.role === 'parent' ? '/tutor/pesan' : '/ortu/pesan') + `?anak=${t.student_id}`); return { ok:1 }; }));
