import { Router } from 'express'; import path from 'node:path'; import fs from 'node:fs';
import { db, get, all, run, insert, update, now, localDate, settings, DEFAULTS, tx, audit, notify, backup, BACKUPS } from '../db.js';
import { h, need, valid, Err, hashPassword, canSee } from '../auth.js'; import { skillMap, dayStatus, recommend, advance } from '../mastery.js';
import { PW, USERNAME, upload, store } from './common.js'; import { SKILLS, phaseOf } from '../../shared/vocab.js'; import { audioFile } from '../../shared/keys.js'; import { adminXlsx } from '../reports.js';
export const r = Router(); r.use(need('admin'));
const pusat = (req, _res, next) => req.user.branch_id ? next(new Err(403, 'Hanya admin pusat yang dapat mengubah bagian ini.')) : next();
const B = (u, col = 'u.branch_id') => u.branch_id ? ` AND ${col}=${Number(u.branch_id)}` : '';
const branchOf = (u, v) => { const b = u.branch_id || v; if (!b || !get('SELECT 1 FROM branches WHERE id=?', b)) throw new Err(422, 'Pilih cabang.'); return b; };
const refUser = (u, id, role) => { const x = get('SELECT * FROM users WHERE id=? AND role=?', id, role); if (!x || (u.branch_id && x.branch_id !== u.branch_id)) throw new Err(404, 'Pengguna tidak ditemukan.'); return x; };

function studentRows(u, q = '') {
  const S = all(`SELECT s.id,u.name,s.nickname,u.username,u.phone,u.active,u.branch_id,b.name branch,s.birth_date,s.class_id,c.name class_name,s.unlocked_day,s.level_locked,s.start_day,s.avatar,s.consent_at,s.consent_by,s.consent_photo,s.completed_at,u.last_login,(SELECT GROUP_CONCAT(parent_id) FROM student_parent WHERE student_id=s.id) parents,(SELECT GROUP_CONCAT(tutor_id) FROM student_tutor WHERE student_id=s.id) tutors,(SELECT COUNT(*) FROM student_progress WHERE student_id=s.id) done,(SELECT MAX(finished_at) FROM activity_runs WHERE student_id=s.id) last_at FROM students s JOIN users u ON u.id=s.id LEFT JOIN branches b ON b.id=u.branch_id LEFT JOIN classes c ON c.id=s.class_id WHERE (u.name LIKE ? OR u.username LIKE ?)${B(u)} ORDER BY u.name`, `%${q}%`, `%${q}%`);
  return S.map(s => ({ ...s, parents:(s.parents || '').split(',').filter(Boolean).map(Number), tutors:(s.tutors || '').split(',').filter(Boolean).map(Number) }));
}
const lite = sid => { const sk = skillMap(sid), v = sk.filter(s => s.score !== null); return { skills:sk.map(s => ({ skill:s.skill, level:s.level, score:s.score, label:s.label })), avg:v.length ? Math.round(v.reduce((t, s) => t + s.score, 0) / v.length) : null }; };
r.get('/dashboard', h(req => {
  const u = req.user, c = (role, x = '') => get(`SELECT COUNT(*) c FROM users u WHERE role=? AND active=1${B(u)}${x}`, role).c, st = studentRows(u).filter(s => s.active).map(s => ({ ...s, ...lite(s.id) })), av = st.filter(s => s.avg !== null);
  const dist = SKILLS.map(k => { const d = [0, 0, 0, 0]; st.forEach(s => { const l = s.skills.find(x => x.skill === k.id).level; if (l !== null) d[l]++; }); return { skill:k.id, name:k.name, short:k.short, dist:d }; });
  const d7 = Array.from({ length:14 }, (_, i) => localDate(new Date(Date.now() - (13 - i) * 864e5))), cnt = {};
  for (const x of all(`SELECT r.finished_at f FROM activity_runs r JOIN users u ON u.id=r.student_id WHERE r.finished_at>?${B(u)}`, new Date(Date.now() - 15 * 864e5).toISOString())) { const k = localDate(x.f); cnt[k] = (cnt[k] || 0) + 1; }
  return { students:c('student'), tutors:c('tutor'), parents:c('parent'), classes:get(`SELECT COUNT(*) c FROM classes c WHERE active=1${B(u, 'c.branch_id')}`).c, meetings:get(`SELECT COUNT(*) c FROM meetings m JOIN users u ON u.id=m.tutor_id WHERE m.ended_at IS NOT NULL${B(u)}`).c, completed:st.filter(s => s.completed_at).length,
    average:av.length ? Math.round(av.reduce((t, s) => t + s.avg, 0) / av.length) : null, assessed:av.length, dist, daily:d7.map(d => ({ date:d, n:cnt[d] || 0 })),
    struggling:st.filter(s => s.skills.some(k => k.level !== null && k.level < 2 && k.score !== null)).map(s => { const w = s.skills.filter(k => k.level !== null && k.level < 2).sort((a, b) => a.score - b.score)[0]; return { id:s.id, name:s.name, branch:s.branch, skill:SKILLS.find(k => k.id === w.skill).name, label:w.label, score:w.score, by:w.by }; }).sort((a, b) => a.score - b.score).slice(0, 8),
    noConsent:st.filter(s => !s.consent_at).length, noTutor:st.filter(s => !s.tutors.length && !s.class_id).length,
    recent:all(`SELECT r.finished_at,r.stars,r.total,r.first_try,r.via,s.nickname,s.id student_id,COALESCE(a.title,CASE r.via WHEN 'tes_awal' THEN 'Tes kemampuan awal' ELSE 'Latihan Pintar' END) title,a.day_id day FROM activity_runs r JOIN students s ON s.id=r.student_id JOIN users u ON u.id=s.id LEFT JOIN learning_activities a ON a.id=r.activity_id WHERE r.finished_at IS NOT NULL${B(u)} ORDER BY r.finished_at DESC LIMIT 12`),
    branches:u.branch_id ? [] : all(`SELECT b.id,b.name,(SELECT COUNT(*) FROM users WHERE role='student' AND active=1 AND branch_id=b.id) students,(SELECT COUNT(*) FROM users WHERE role='tutor' AND active=1 AND branch_id=b.id) tutors,(SELECT COUNT(*) FROM classes WHERE active=1 AND branch_id=b.id) classes FROM branches b WHERE b.active=1 ORDER BY b.name`) };
}));
r.get('/lookups', h(req => { const u = req.user; return { branches:all(`SELECT id,name FROM branches b WHERE active=1${B(u, 'b.id')} ORDER BY name`), classes:all(`SELECT id,name,branch_id FROM classes c WHERE active=1${B(u, 'c.branch_id')} ORDER BY name`), tutors:all(`SELECT id,name,branch_id FROM users u WHERE role='tutor' AND active=1${B(u)} ORDER BY name`), parents:all(`SELECT id,name,username,branch_id FROM users u WHERE role='parent' AND active=1${B(u)} ORDER BY name`), students:all(`SELECT u.id,u.name,u.branch_id FROM users u WHERE role='student' AND active=1${B(u)} ORDER BY name`) }; }));

/* ---- cabang ---- */
const BR = { name:['text', { req:1, max:80, label:'Nama cabang' }], address:['text', { max:200 }], phone:['text', { max:30 }], active:['bool'] };
r.get('/branches', h(req => all(`SELECT b.*,(SELECT COUNT(*) FROM users WHERE role='student' AND active=1 AND branch_id=b.id) students,(SELECT COUNT(*) FROM users WHERE role='tutor' AND active=1 AND branch_id=b.id) tutors FROM branches b WHERE 1${B(req.user, 'b.id')} ORDER BY name`)));
r.post('/branches', pusat, h(req => { const v = valid(req.body, BR), id = insert('branches', v); audit(req.user, 'menambah', 'cabang', id, v.name); return { id }; }));
r.put('/branches/:id', pusat, h(req => { const v = valid(req.body, BR); update('branches', req.params.id, v); audit(req.user, 'mengubah', 'cabang', req.params.id, v); return { ok:1 }; }));

/* ---- akun ---- */
const P = { name:['text', { req:1, max:80, label:'Nama' }], username:['text', USERNAME], phone:['text', { max:30 }], email:['text', { max:120, re:/^\S+@\S+\.\S+$/, msg:'Email tidak sah.' }], branch_id:['int', {}] };
const ST = { nickname:['text', { req:1, max:20, label:'Nama panggilan' }], birth_date:['date', { label:'Tanggal lahir' }], class_id:['int', {}], parents:['ids', { def:[] }], tutors:['ids', { def:[] }], consent:['bool'], consent_photo:['bool'] };
const pwRule = role => role === 'student' ? { ...PW, min:6 } : PW;
function links(u, id, v, branch) {
  if (v.class_id && get('SELECT branch_id b FROM classes WHERE id=?', v.class_id)?.b !== branch) throw new Err(422, 'Kelas tidak berada di cabang siswa.');
  v.parents?.forEach(p => refUser(u, p, 'parent')); v.tutors?.forEach(p => refUser(u, p, 'tutor'));
  if (v.parents) { run('DELETE FROM student_parent WHERE student_id=?', id); v.parents.forEach(p => insert('student_parent', { student_id:id, parent_id:p })); }
  if (v.tutors) { run('DELETE FROM student_tutor WHERE student_id=?', id); v.tutors.forEach(p => insert('student_tutor', { student_id:id, tutor_id:p })); }
}
const clash = e => { if (String(e.code).startsWith('SQLITE_CONSTRAINT_UNIQUE')) throw new Err(422, 'Nama tersebut sudah dipakai. Pilih yang lain.'); throw e; };
r.get('/users', h(req => { const role = req.query.role, q = String(req.query.q || ''); if (role === 'student') return studentRows(req.user, q).map(s => ({ ...s, ...lite(s.id) })); if (!['admin', 'tutor', 'parent'].includes(role)) throw new Err(422, 'Peran tidak dikenal.');
  return all(`SELECT u.id,u.name,u.username,u.phone,u.email,u.branch_id,b.name branch,u.active,u.last_login,u.must_change,(SELECT specialization FROM tutors WHERE user_id=u.id) specialization,(SELECT GROUP_CONCAT(s.nickname,', ') FROM students s WHERE s.id IN(SELECT student_id FROM student_parent WHERE parent_id=u.id UNION SELECT student_id FROM student_tutor WHERE tutor_id=u.id UNION SELECT s2.id FROM students s2 JOIN classes c ON c.id=s2.class_id WHERE c.tutor_id=u.id)) students FROM users u LEFT JOIN branches b ON b.id=u.branch_id WHERE role=? AND (u.name LIKE ? OR u.username LIKE ?)${B(req.user)} ORDER BY u.name`, role, `%${q}%`, `%${q}%`); }));
r.post('/users', h(async req => {
  const role = req.body.role; if (!['admin', 'tutor', 'parent', 'student'].includes(role)) throw new Err(422, 'Peran tidak dikenal.');
  const v = valid(req.body, { ...P, password:['text', pwRule(role)] }), s = role === 'student' ? valid(req.body, ST) : null;
  const branch = role === 'admin' && !req.user.branch_id && !v.branch_id ? null : branchOf(req.user, v.branch_id), password_hash = await hashPassword(v.password);
  try { return tx(() => {
    const id = insert('users', { role, name:v.name, username:v.username, phone:v.phone || '', email:v.email || '', branch_id:branch, password_hash, must_change:role === 'student' ? 0 : 1, created_at:now() });
    if (role === 'tutor') insert('tutors', { user_id:id, specialization:String(req.body.specialization || '').slice(0, 120) }); if (role === 'parent') insert('parents', { user_id:id });
    if (s) { insert('students', { id, nickname:s.nickname, birth_date:s.birth_date || null, class_id:s.class_id || null, consent_at:s.consent ? now() : null, consent_by:s.consent ? `Tertulis, dicatat ${req.user.name}` : null, consent_photo:s.consent && s.consent_photo ? 1 : 0 }); links(req.user, id, s, branch); s.parents?.forEach(p => !s.consent && notify(p, `Persetujuan data untuk ${s.nickname}`, 'Setujui penggunaan data agar anak bisa mulai belajar.', '/ortu')); }
    audit(req.user, 'menambah', role, id, v.name); return { id };
  }); } catch (e) { clash(e); }
}));
r.put('/users/:id', h(async req => {
  const u = get('SELECT * FROM users WHERE id=?', req.params.id); if (!u) throw new Err(404, 'Akun tidak ditemukan.'); refUser(req.user, u.id, u.role);
  const v = valid(req.body, { ...P, password:['text', { ...pwRule(u.role), req:0 }] }), s = u.role === 'student' ? valid(req.body, ST) : null, branch = u.role === 'admin' && !req.user.branch_id && !v.branch_id ? null : branchOf(req.user, v.branch_id);
  if (u.id === req.user.id && branch !== req.user.branch_id) throw new Err(422, 'Cabang akun Anda sendiri tidak bisa diubah.');
  const ph = v.password ? await hashPassword(v.password) : null;
  try { tx(() => {
    update('users', u.id, { name:v.name, username:v.username, phone:v.phone || '', email:v.email || '', branch_id:branch });
    if (ph) { run('UPDATE users SET password_hash=?,must_change=?,failed=0,locked_until=NULL WHERE id=?', ph, u.role === 'student' || u.id === req.user.id ? 0 : 1, u.id); if (u.id !== req.user.id) run('DELETE FROM sessions WHERE user_id=?', u.id); }
    if (u.role === 'tutor') run('INSERT INTO tutors VALUES(?,?) ON CONFLICT DO UPDATE SET specialization=excluded.specialization', u.id, String(req.body.specialization || '').slice(0, 120));
    if (s) { const o = get('SELECT * FROM students WHERE id=?', u.id); update('students', u.id, { nickname:s.nickname, birth_date:s.birth_date || null, class_id:s.class_id || null, ...(s.consent && !o.consent_at ? { consent_at:now(), consent_by:`Tertulis, dicatat ${req.user.name}`, consent_photo:s.consent_photo || 0 } : {}) }); links(req.user, u.id, s, branch); }
    const ch = Object.keys(v).filter(k => k !== 'password' && String(v[k] ?? '') !== String(u[k] ?? '')); audit(req.user, 'mengubah', u.role, u.id, `${v.name}${ch.length ? ': ' + ch.join(', ') : ''}${ph ? ' (kata sandi diganti)' : ''}`);
  }); } catch (e) { clash(e); } return { ok:1 };
}));
const lastAdmin = u => { if (u.role === 'admin' && !u.branch_id && get("SELECT COUNT(*) c FROM users WHERE role='admin' AND branch_id IS NULL AND active=1").c < 2) throw new Err(409, 'Harus ada minimal satu admin pusat yang aktif.'); };
r.put('/users/:id/active', h(req => { const u = get('SELECT * FROM users WHERE id=?', req.params.id); if (!u) throw new Err(404, 'Akun tidak ditemukan.'); refUser(req.user, u.id, u.role); if (u.id === req.user.id) throw new Err(409, 'Akun yang sedang dipakai tidak bisa dinonaktifkan.'); const a = req.body.active ? 1 : 0; if (!a) lastAdmin(u); run('UPDATE users SET active=? WHERE id=?', a, u.id); if (!a) run('DELETE FROM sessions WHERE user_id=?', u.id); audit(req.user, a ? 'mengaktifkan' : 'menonaktifkan', u.role, u.id, u.name); return { ok:1 }; }));
r.delete('/users/:id', h(req => { const u = get('SELECT * FROM users WHERE id=?', req.params.id); if (!u) throw new Err(404, 'Akun tidak ditemukan.'); refUser(req.user, u.id, u.role); if (u.id === req.user.id) throw new Err(409, 'Akun yang sedang dipakai tidak bisa dihapus.'); if (u.active) throw new Err(409, 'Nonaktifkan akun ini dahulu sebelum menghapusnya.'); if (req.body.confirm !== u.username) throw new Err(422, 'Ketik nama pengguna untuk memastikan.');
  if (u.role === 'tutor' && get('SELECT 1 FROM meetings WHERE tutor_id=?', u.id)) throw new Err(409, 'Tutor ini punya riwayat pertemuan. Biarkan nonaktif agar riwayat siswa tetap utuh.'); lastAdmin(u);
  run('DELETE FROM users WHERE id=?', u.id); audit(req.user, 'menghapus', u.role, u.id, u.name); return { ok:1 }; }));
r.put('/students/:sid/access', h(req => { if (!canSee(req.user, req.params.sid)) throw new Err(404, 'Siswa tidak ditemukan.'); const v = valid(req.body, { unlocked_day:['int', { req:1, min:1, max:32, label:'Hari' }], level_locked:['bool'] }); run('UPDATE students SET unlocked_day=?,level_locked=? WHERE id=?', v.unlocked_day, v.level_locked || 0, req.params.sid); audit(req.user, 'mengatur level', 'siswa', req.params.sid, v); return { ok:1 }; }));

/* ---- kelas & jadwal ---- */
const CL = { name:['text', { req:1, max:80, label:'Nama kelas' }], branch_id:['int', {}], tutor_id:['int', {}], capacity:['int', { min:1, max:60, def:10, label:'Kapasitas' }], active:['bool'] };
const cls = (u, id) => { const c = get('SELECT * FROM classes WHERE id=?', id); if (!c || (u.branch_id && c.branch_id !== u.branch_id)) throw new Err(404, 'Kelas tidak ditemukan.'); return c; };
r.get('/classes', h(req => all(`SELECT c.*,b.name branch,u.name tutor,(SELECT COUNT(*) FROM students s JOIN users x ON x.id=s.id WHERE s.class_id=c.id AND x.active=1) students FROM classes c JOIN branches b ON b.id=c.branch_id LEFT JOIN users u ON u.id=c.tutor_id WHERE 1${B(req.user, 'c.branch_id')} ORDER BY c.name`)));
r.post('/classes', h(req => { const v = valid(req.body, CL); v.branch_id = branchOf(req.user, v.branch_id); v.capacity ??= 10; if (v.tutor_id) refUser(req.user, v.tutor_id, 'tutor'); const id = insert('classes', v); audit(req.user, 'menambah', 'kelas', id, v.name); return { id }; }));
r.put('/classes/:id', h(req => { cls(req.user, req.params.id); const v = valid(req.body, CL); v.branch_id = branchOf(req.user, v.branch_id); if (v.tutor_id) refUser(req.user, v.tutor_id, 'tutor'); update('classes', req.params.id, v); audit(req.user, 'mengubah', 'kelas', req.params.id, v.name); return { ok:1 }; }));
r.delete('/classes/:id', h(req => { const c = cls(req.user, req.params.id); if (get('SELECT 1 FROM students WHERE class_id=?', c.id)) throw new Err(409, 'Pindahkan siswa dari kelas ini dahulu.'); run('DELETE FROM classes WHERE id=?', c.id); audit(req.user, 'menghapus', 'kelas', c.id, c.name); return { ok:1 }; }));
const SC = { tutor_id:['int', { req:1, label:'Tutor' }], class_id:['int', {}], student_id:['int', {}], date:['date', { req:1, label:'Tanggal' }], start_time:['time', { req:1, label:'Jam mulai' }], end_time:['time', { req:1, label:'Jam selesai' }], note:['text', { max:200 }] };
function sched(u, b, skip = 0) { const v = valid(b, SC); if (v.end_time <= v.start_time) throw new Err(422, 'Jam selesai harus setelah jam mulai.'); const t = refUser(u, v.tutor_id, 'tutor'); if (!v.class_id === !v.student_id) throw new Err(422, 'Pilih salah satu: kelas atau siswa.'); if (v.class_id) cls(u, v.class_id); else refUser(u, v.student_id, 'student'); v.class_id ||= null; v.student_id ||= null; v.branch_id = t.branch_id; v.note ||= '';
  const x = get("SELECT * FROM schedules WHERE tutor_id=? AND date=? AND start_time<? AND end_time>? AND id<>? AND status<>'batal'", v.tutor_id, v.date, v.end_time, v.start_time, skip); if (x) throw new Err(409, `Bentrok: tutor sudah punya jadwal ${x.date} pukul ${x.start_time}–${x.end_time}.`); return v; }
r.get('/schedules', h(req => all(`SELECT s.*,u.name tutor,c.name class_name,st.nickname student_name FROM schedules s JOIN users u ON u.id=s.tutor_id LEFT JOIN classes c ON c.id=s.class_id LEFT JOIN students st ON st.id=s.student_id WHERE s.date BETWEEN ? AND ?${B(req.user, 's.branch_id')} ORDER BY s.date,s.start_time`, String(req.query.from || '0000'), String(req.query.to || '9999'))));
r.post('/schedules', h(req => { const w = valid(req.body, { weeks:['int', { min:1, max:26, label:'Jumlah minggu' }] }).weeks || 1; return tx(() => { let id; for (let i = 0; i < w; i++) { const d = new Date(req.body.date + 'T00:00:00Z'); if (!isNaN(d)) d.setUTCDate(d.getUTCDate() + i * 7); id = insert('schedules', sched(req.user, { ...req.body, date:isNaN(d) ? req.body.date : d.toISOString().slice(0, 10) })); } audit(req.user, 'menambah', 'jadwal', id, `${w} pertemuan mulai ${req.body.date}`); return { id, count:w }; }); }));
const schOwn = (u, id) => { const s = get('SELECT * FROM schedules WHERE id=?', id); if (!s || (u.branch_id && s.branch_id !== u.branch_id)) throw new Err(404, 'Jadwal tidak ditemukan.'); return s; };
r.put('/schedules/:id', h(req => { schOwn(req.user, req.params.id); update('schedules', req.params.id, { ...sched(req.user, req.body, +req.params.id), ...(['terjadwal', 'selesai', 'batal'].includes(req.body.status) ? { status:req.body.status } : {}) }); audit(req.user, 'mengubah', 'jadwal', req.params.id); return { ok:1 }; }));
r.delete('/schedules/:id', h(req => { schOwn(req.user, req.params.id); run('DELETE FROM schedules WHERE id=?', req.params.id); audit(req.user, 'menghapus', 'jadwal', req.params.id); return { ok:1 }; }));

/* ---- program, materi, tantangan ---- */
r.get('/program', h(() => ({ days:all('SELECT * FROM learning_days'), activities:all('SELECT a.*,(SELECT COUNT(*) FROM questions WHERE activity_id=a.id) questions,(SELECT COUNT(*) FROM activity_runs WHERE activity_id=a.id AND finished_at IS NOT NULL) plays,(SELECT ROUND(100.0*SUM(first_try)/NULLIF(SUM(total),0)) FROM activity_runs WHERE activity_id=a.id AND finished_at IS NOT NULL) acc FROM learning_activities a ORDER BY day_id,pos') })));
r.put('/days/:id', pusat, h(req => { const v = valid(req.body, { title:['text', { req:1, max:60, label:'Judul' }], focus:['text', { max:120 }] }); update('learning_days', req.params.id, v); audit(req.user, 'mengubah', 'hari program', req.params.id, v.title); return { ok:1 }; }));
r.put('/activities/:id', pusat, h(req => { const a = get('SELECT * FROM learning_activities WHERE id=?', req.params.id); if (!a) throw new Err(404, 'Tantangan tidak ditemukan.'); const v = valid(req.body, { title:['text', { req:1, max:60, label:'Judul' }], instruction:['text', { req:1, max:160, label:'Instruksi' }], active:['bool'], pos:['int', { min:1, max:30 }] }); if (v.active === 0 && a.active && get('SELECT COUNT(*) c FROM learning_activities WHERE day_id=? AND active=1', a.day_id).c <= 6) throw new Err(409, 'Setiap hari minimal memiliki 6 tantangan aktif.'); if (v.instruction !== a.instruction) ensureAudio('teks:' + v.instruction, v.instruction); update('learning_activities', a.id, v); audit(req.user, 'mengubah', 'tantangan', a.id, v.title); return { ok:1 }; }));
r.post('/activities/:id/move', pusat, h(req => { const a = get('SELECT * FROM learning_activities WHERE id=?', req.params.id), d = req.body.dir < 0; const o = a && get(`SELECT * FROM learning_activities WHERE day_id=? AND pos${d ? '<' : '>'}? ORDER BY pos ${d ? 'DESC' : ''} LIMIT 1`, a.day_id, a.pos); if (o) tx(() => { update('learning_activities', a.id, { pos:o.pos }); update('learning_activities', o.id, { pos:a.pos }); }); return { ok:1 }; }));
r.get('/activities/:id/questions', h(req => all('SELECT id,pos,kind,skill,item,scored,answer,payload FROM questions WHERE activity_id=? ORDER BY pos', req.params.id).map(q => ({ ...q, payload:JSON.parse(q.payload) }))));
const ensureAudio = (key, text) => ['lala', 'bimo'].forEach(voice => run("INSERT OR IGNORE INTO audio_assets(key,voice,text,source) VALUES(?,?,?,'belum')", key, voice, text));
// Tantangan buatan admin: pilihan (dengan gambar/kata) atau susun suku kata/kata.
r.post('/activities', pusat, h(req => {
  const v = valid(req.body, { day_id:['int', { req:1, min:1, max:32, label:'Hari' }], title:['text', { req:1, max:60, label:'Judul' }], instruction:['text', { req:1, max:160, label:'Instruksi' }], kind:['text', { req:1, re:/^(pilih|susun)$/ }], skill:['text', { req:1, label:'Kemampuan' }] }), Q = req.body.questions;
  if (!SKILLS.some(s => s.id === v.skill)) throw new Err(422, 'Kemampuan tidak dikenal.'); if (!Array.isArray(Q) || !Q.length || Q.length > 15) throw new Err(422, 'Buat 1 sampai 15 soal.');
  return tx(() => {
    const id = insert('learning_activities', { day_id:v.day_id, pos:get('SELECT MAX(pos) m FROM learning_activities WHERE day_id=?', v.day_id).m + 1, type:v.kind === 'pilih' ? 'tebak' : 'susun', title:v.title, instruction:v.instruction, custom:1 }); ensureAudio('teks:' + v.instruction, v.instruction);
    Q.forEach((q, i) => {
      const x = valid(q, { ask:['text', { req:1, max:140, label:`Soal ${i + 1}: pertanyaan` }], answer:['text', { req:1, max:120, label:`Soal ${i + 1}: jawaban` }], img:['text', { max:30 }] }), key = 'teks:' + x.ask, img = x.img || undefined; ensureAudio(key, x.ask); let p;
      if (v.kind === 'pilih') { const w = [].concat(q.wrong || []).map(s => String(s).trim()).filter(Boolean).slice(0, 3); if (!w.length || new Set([...w, x.answer]).size !== w.length + 1) throw new Err(422, `Soal ${i + 1}: isi pengecoh yang berbeda dari jawaban.`); p = { say:[key], prompt:{ ask:x.ask, img }, opts:[x.answer, ...w].map(t => ({ v:t, t })), ans:x.answer }; }
      else { const parts = x.answer.split(/[\s-]+/).filter(Boolean), sep = x.answer.includes(' ') ? 1 : 0; if (parts.length < 2) throw new Err(422, `Soal ${i + 1}: pisahkan bagian dengan strip (bo-la) atau spasi.`); p = { say:[key], img, sep, tiles:parts, ans:parts.join('|') }; }
      insert('questions', { activity_id:id, pos:i + 1, kind:v.kind, skill:v.skill, item:x.answer.replace(/-/g, ''), scored:1, answer:p.ans, payload:JSON.stringify(p) });
    });
    audit(req.user, 'menambah', 'tantangan', id, v.title); return { id };
  });
}));
r.delete('/activities/:id', pusat, h(req => { const a = get('SELECT * FROM learning_activities WHERE id=?', req.params.id); if (!a?.custom) throw new Err(409, 'Tantangan bawaan hanya bisa dinonaktifkan.'); if (get('SELECT 1 FROM activity_runs WHERE activity_id=?', a.id)) throw new Err(409, 'Tantangan ini sudah dikerjakan siswa. Nonaktifkan saja.'); run('DELETE FROM learning_activities WHERE id=?', a.id); audit(req.user, 'menghapus', 'tantangan', a.id, a.title); return { ok:1 }; }));

/* ---- audio & gambar ---- */
const AUD = path.resolve('client/public/audio');
r.get('/audio', h(req => { const q = `%${req.query.q || ''}%`, kind = String(req.query.kind || ''); const rows = all(`SELECT * FROM audio_assets WHERE voice=? AND (text LIKE ? OR key LIKE ?) ${kind ? 'AND key LIKE ?' : ''} ORDER BY key`, ['bimo', 'wawa'].includes(req.query.voice) ? req.query.voice : 'lala', q, q, ...(kind ? [kind + ':%'] : [])).map(a => ({ ...a, ready:!!a.file || fs.existsSync(path.join(AUD, a.voice, audioFile(a.key) + '.mp3')) })); return { total:rows.length, missing:rows.filter(a => !a.ready).length, rows:(req.query.missing ? rows.filter(a => !a.ready) : rows).slice(0, 100) }; }));
r.post('/audio/:id', pusat, upload.single('file'), h(req => { const a = get('SELECT * FROM audio_assets WHERE id=?', req.params.id); if (!a) throw new Err(404, 'Audio tidak ditemukan.'); const f = store(req.file, 'audio'); update('audio_assets', a.id, { file:f.file, source:'rekaman', updated_at:now() }); audit(req.user, 'mengganti', 'audio', a.id, `${a.voice}: ${a.text}`); return { file:f.file }; }));
r.delete('/audio/:id', pusat, h(req => { const a = get('SELECT * FROM audio_assets WHERE id=?', req.params.id); if (!a) throw new Err(404, 'Audio tidak ditemukan.'); update('audio_assets', a.id, { file:null, source:'bawaan', updated_at:now() }); audit(req.user, 'mengembalikan', 'audio', a.id, a.text); return { ok:1 }; }));
r.get('/images', h(() => all('SELECT * FROM image_assets ORDER BY key')));
r.post('/images/:key', pusat, upload.single('file'), h(req => { if (!get('SELECT 1 FROM image_assets WHERE key=?', req.params.key)) throw new Err(404, 'Gambar tidak ditemukan.'); const f = store(req.file, 'image'); run("UPDATE image_assets SET file=?,source='unggahan',updated_at=? WHERE key=?", f.file, now(), req.params.key); audit(req.user, 'mengganti', 'gambar', req.params.key); return f; }));
r.delete('/images/:key', pusat, h(req => { run("UPDATE image_assets SET file=NULL,source='bawaan' WHERE key=?", req.params.key); audit(req.user, 'mengembalikan', 'gambar', req.params.key); return { ok:1 }; }));

/* ---- laporan, pengaturan, riwayat, cadangan ---- */
r.get('/report.xlsx', h((req, res) => adminXlsx(res, req.user, studentRows(req.user).map(s => ({ ...s, skillsFull:skillMap(s.id), land:phaseOf(s.unlocked_day).land, rec:recommend(s.id) })))));
r.get('/settings', h(() => settings()));
r.put('/settings', pusat, h(req => {
  const n = (label, min, max) => ['int', { req:1, min, max, label }], v = valid(req.body, { org_name:['text', { req:1, max:60, label:'Nama lembaga' }], timezone:['text', { req:1, re:/^Asia\/(Jakarta|Makassar|Jayapura)$/, msg:'Zona waktu tidak dikenal.' }], pass_accuracy:n('Ketepatan minimal', 0, 100), pass_activities:n('Aktivitas minimal', 10, 100), level_mulai:n('Batas Mulai berkembang', 1, 97), level_sesuai:n('Batas Berkembang sesuai target', 2, 98), level_mahir:n('Batas Mahir', 3, 100), min_answers:n('Jawaban minimal', 3, 30), coins_per_star:n('Koin per bintang', 0, 50) });
  if (!(v.level_mulai < v.level_sesuai && v.level_sesuai < v.level_mahir)) throw new Err(422, 'Batas tingkat harus berurutan naik.');
  tx(() => { for (const k in DEFAULTS) run('INSERT INTO app_settings VALUES(?,?) ON CONFLICT DO UPDATE SET value=excluded.value', k, JSON.stringify(v[k])); }); audit(req.user, 'mengubah', 'pengaturan', '', v); return settings();
}));
r.get('/audit', h(req => all(`SELECT * FROM audit_logs a WHERE (entity LIKE ? OR user_name LIKE ? OR detail LIKE ?)${B(req.user, 'a.branch_id')} ORDER BY id DESC LIMIT 200`, ...Array(3).fill(`%${req.query.q || ''}%`))));
r.get('/backups', pusat, h(() => fs.readdirSync(BACKUPS).filter(f => f.endsWith('.db')).sort().reverse().map(f => ({ file:f, size:fs.statSync(path.join(BACKUPS, f)).size, at:fs.statSync(path.join(BACKUPS, f)).mtime }))));
r.post('/backups', pusat, h(async req => { const f = await backup(); audit(req.user, 'membuat', 'cadangan', '', f); return { file:f }; }));
r.get('/backups/:file', pusat, h((req, res) => { const f = path.basename(req.params.file); if (!/^wahana-[\w-]+\.db$/.test(f) || !fs.existsSync(path.join(BACKUPS, f))) throw new Err(404, 'Cadangan tidak ditemukan.'); audit(req.user, 'mengunduh', 'cadangan', '', f); res.download(path.join(BACKUPS, f)); }));
