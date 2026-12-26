// Mesin penilaian: tingkat kemampuan dihitung dari jawaban, bukan dari jumlah aktivitas yang selesai.
import { get, all, run, insert, now, settings, localDate, notify, parentsOf, tx } from './db.js';
import { SKILLS, LEVELS, PHASES, phaseOf, PHASE_BADGE, BADGES } from '../shared/vocab.js';
import { Err } from './auth.js';

// Mahir juga menuntut keluasan: jumlah huruf/suku kata/kata berbeda yang benar pada percobaan pertama
const BREADTH = { huruf:20, bunyi:18, suku:24, gabung:15, kata:15, kalimat:12, paragraf:5, paham:3 };
export function autoSkill(sid, skill, S = settings()) {
  const rows = all('SELECT run_id,question_id,attempt,correct,hinted,item,created_at FROM answers WHERE student_id=? AND skill=? ORDER BY created_at DESC, id DESC LIMIT 160', sid, skill);
  const g = new Map();
  for (const r of rows) { const k = r.run_id + '|' + r.question_id + '|' + r.item; const x = g.get(k) || { credit:0, item:r.item, day:r.created_at.slice(0, 10) }; if (r.correct) x.credit = Math.max(x.credit, r.attempt === 1 ? (r.hinted ? .6 : 1) : r.attempt === 2 ? .4 : 0); g.set(k, x); }
  const q = [...g.values()].slice(0, 30), n = q.length;
  if (n < S.min_answers) return { skill, n, score:null, level:null };
  let w = 0, s = 0; q.forEach((x, i) => { const k = 1 - i / (n * 1.6); w += k; s += k * x.credit; });
  const score = Math.round(100 * s / w);
  const wide = () => get('SELECT COUNT(DISTINCT item) c FROM answers WHERE student_id=? AND skill=? AND attempt=1 AND correct=1', sid, skill).c >= BREADTH[skill];
  const level = score >= S.level_mahir && n >= 12 && wide() ? 3 : score >= S.level_sesuai ? 2 : score >= S.level_mulai ? 1 : 0;
  return { skill, n, score, level };
}
export function skillMap(sid) {
  const S = settings(), tut = Object.fromEntries(all(`SELECT skill,level,note,created_at FROM assessments a WHERE student_id=? AND kind='tutor' AND id=(SELECT MAX(id) FROM assessments WHERE student_id=a.student_id AND kind='tutor' AND skill=a.skill)`, sid).map(r => [r.skill, r]));
  return SKILLS.map(k => { const a = autoSkill(sid, k.id, S), t = tut[k.id]; const useT = t && t.level !== null; const level = useT ? t.level : a.level;
    return { ...a, name:k.name, short:k.short, auto:a.level, level, label:level === null ? 'Belum ada penilaian' : LEVELS[level], by:useT ? 'tutor' : 'otomatis', tutorNote:useT ? t.note : '' }; });
}
export function weakItems(sid) {
  const rows = all('SELECT skill,item,attempt,correct FROM answers WHERE student_id=? AND attempt=1 ORDER BY id DESC LIMIT 600', sid), g = new Map();
  for (const r of rows) { if (!r.item) continue; const k = r.skill + '|' + r.item, x = g.get(k) || { skill:r.skill, item:r.item, n:0, ok:0 }; if (x.n < 6) { x.n++; x.ok += r.correct; } g.set(k, x); }
  return [...g.values()].filter(x => x.ok / x.n < .6 && x.n - x.ok >= 1).sort((a, b) => (a.ok / a.n) - (b.ok / b.n) || b.n - a.n).slice(0, 12);
}
const HOME = {
  huruf:['Cari huruf %s pada bungkus makanan atau papan nama di sekitar rumah.', 'Tulis huruf %s di atas tepung atau pasir memakai jari.', 'Nyanyikan lagu ABC sambil menunjuk kartu huruf.'],
  bunyi:['Main tebak bunyi: sebut benda di rumah yang diawali bunyi %s.', 'Ucapkan bunyi huruf bersama anak sambil bercermin dan melihat bentuk mulut.', 'Kumpulkan tiga benda yang bunyi awalnya sama.'],
  suku:['Buat kartu suku kata %s lalu bacakan bergantian.', 'Tepuk tangan satu kali untuk setiap suku kata pada nama anggota keluarga.', 'Lompat ke kertas berisi suku kata yang Anda sebutkan.'],
  gabung:['Susun potongan kertas suku kata menjadi kata %s.', 'Main sambung suku kata: Anda sebut "bo", anak menebak "la".', 'Tempel nama benda di rumah lalu baca bersama.'],
  kata:['Baca label belanjaan dan cari kata seperti %s.', 'Main kotak kata: ambil satu kartu, baca, lalu tunjukkan bendanya.', 'Minta anak membacakan daftar belanja pendek.'],
  kalimat:['Tulis satu kalimat pendek tentang hari ini lalu baca bersama.', 'Baca bergantian: Anda satu kalimat, anak satu kalimat.', 'Minta anak menunjuk setiap kata saat membaca.'],
  paragraf:['Baca satu halaman buku cerita bergambar bersama, sekitar 10 menit.', 'Minta anak membacakan ulang bacaan "%s".', 'Berhenti di setiap titik dan tarik napas bersama.'],
  paham:['Setelah membaca, tanyakan: siapa tokohnya, di mana, dan apa yang terjadi?', 'Minta anak menceritakan ulang dengan kata-katanya sendiri.', 'Gambar bagian cerita yang paling disukai anak.'],
};
export function recommend(sid) {
  const st = get('SELECT * FROM students WHERE id=?', sid), skills = skillMap(sid), ph = phaseOf(st.unlocked_day), weak = weakItems(sid);
  const upto = skills.slice(0, ph.id), low = upto.filter(s => s.level !== null && s.level < 2).sort((a, b) => a.score - b.score)[0];
  const focus = low || upto[upto.length - 1], items = weak.filter(w => w.skill === focus.skill).map(w => w.item).slice(0, 3);
  const next = get(`SELECT a.id,a.title,a.day_id AS day,a.type FROM learning_activities a LEFT JOIN student_progress p ON p.activity_id=a.id AND p.student_id=? WHERE a.day_id=? AND a.active=1 ORDER BY (p.completions IS NOT NULL), COALESCE(p.best_acc,0), a.pos LIMIT 1`, sid, st.unlocked_day);
  const ex = items.length ? items.join(', ') : ({ huruf:'a, i, u', bunyi:'b', suku:'ba, bi, bu', gabung:'bo-la', kata:'bebek', paragraf:'terakhir' })[focus.skill] || '';
  return { focus:focus.skill, focusName:focus.name, reason:low ? `${focus.name} masih ${focus.label.toLowerCase()} (${focus.by === 'tutor' ? 'penilaian tutor' : 'skor ' + focus.score}).` : `Melanjutkan ${ph.land}: ${ph.goal.toLowerCase()}.`, items, next, needsPractice:!!low,
    home:HOME[focus.skill].map(s => s.replace('%s', ex)), minutes:'10–15 menit' };
}
const pub = q => ({ id:q.id, kind:q.kind, skill:q.skill, item:q.item, scored:q.scored, ...JSON.parse(q.payload) });
export const publicQuestion = pub;
// Latihan Pintar: soal dari hal yang paling sering keliru, dilengkapi soal fokus.
export function practice(sid) {
  const r = recommend(sid), st = get('SELECT unlocked_day d FROM students WHERE id=?', sid), out = new Map();
  for (const w of weakItems(sid).slice(0, 5)) for (const q of all(`SELECT q.* FROM questions q JOIN learning_activities a ON a.id=q.activity_id WHERE q.skill=? AND q.item=? AND q.scored=1 AND a.active=1 AND a.day_id<=? AND q.kind IN('pilih','susun') ORDER BY RANDOM() LIMIT 2`, w.skill, w.item, st.d)) out.set(q.id, q);
  if (out.size < 8) for (const q of all(`SELECT q.* FROM questions q JOIN learning_activities a ON a.id=q.activity_id WHERE q.skill=? AND q.scored=1 AND a.active=1 AND a.day_id<=? AND q.kind IN('pilih','susun') ORDER BY RANDOM() LIMIT ?`, r.focus, st.d, 8 - out.size)) out.set(q.id, q);
  return { id:null, type:'latihan', title:'Latihan Pintar', instruction:'Yuk, latihan yang paling kamu butuhkan!', focus:r.focusName, questions:[...out.values()].slice(0, 8).map(pub) };
}

function snapshot(sid) { const d = localDate(); for (const s of skillMap(sid)) if (s.score !== null) run('INSERT INTO skill_snapshots VALUES(?,?,?,?,?,?) ON CONFLICT DO UPDATE SET score=excluded.score,level=excluded.level,n=excluded.n', sid, d, s.skill, s.score, s.level, s.n); }
export const refresh = snapshot;
export function award(sid, badge) {
  if (!run('INSERT OR IGNORE INTO achievements VALUES(?,?,?)', sid, badge, now()).changes) return null;
  const st = get('SELECT nickname FROM students WHERE id=?', sid);
  for (const p of parentsOf(sid)) notify(p.id, `${st.nickname} meraih lencana ${BADGES[badge].name}!`, BADGES[badge].desc + '.', `/ortu/pencapaian?anak=${sid}`);
  return badge;
}
export function dayStatus(sid, day) {
  const S = settings(), a = all('SELECT a.id,p.completions c,p.best_acc acc,(SELECT COUNT(*) FROM questions q WHERE q.activity_id=a.id AND q.scored=1) sc FROM learning_activities a LEFT JOIN student_progress p ON p.activity_id=a.id AND p.student_id=? WHERE a.day_id=? AND a.active=1', sid, day);
  const done = a.filter(x => x.c), sc = done.filter(x => x.sc), acc = sc.length ? Math.round(100 * sc.reduce((t, x) => t + x.acc, 0) / sc.length) : 0;
  const enough = a.length > 0 && done.length >= Math.ceil(a.length * S.pass_activities / 100);
  let ok = enough && (!sc.length || acc >= S.pass_accuracy), why = !enough ? 'aktivitas' : ok ? '' : 'ketepatan';
  if (ok && day % 4 === 0) { const ph = phaseOf(day), sk = skillMap(sid)[ph.id - 1]; if (sk.level === null || sk.level < 2) { ok = false; why = 'kemampuan'; } }
  return { day, total:a.length, done:done.length, acc, ok, why };
}
export function advance(sid) {
  const ev = [];
  for (;;) {
    const st = get('SELECT * FROM students WHERE id=?', sid);
    if (st.level_locked || st.completed_at) break;
    const d = st.unlocked_day, s = dayStatus(sid, d); if (!s.ok) break;
    const ph = phaseOf(d);
    if (d % 4 === 0) { const b = award(sid, PHASE_BADGE[ph.id - 1]); if (b) ev.push({ type:'badge', badge:b }); }
    if (d === 32) { run('UPDATE students SET completed_at=? WHERE id=?', now(), sid); ev.push({ type:'tamat' }); for (const p of parentsOf(sid)) notify(p.id, `${st.nickname} menamatkan Petualangan Membaca 32 Hari!`, 'Sertifikat sudah bisa diunduh.', `/ortu/pencapaian?anak=${sid}`); break; }
    run('UPDATE students SET unlocked_day=? WHERE id=?', d + 1, sid); ev.push({ type:d % 4 ? 'hari' : 'wilayah', day:d + 1 });
    for (const p of parentsOf(sid)) notify(p.id, d % 4 ? `${st.nickname} menyelesaikan hari ke-${d}` : `${st.nickname} naik ke ${phaseOf(d + 1).land}!`, `Ketepatan jawaban ${s.acc}%.`, `/ortu/perkembangan?anak=${sid}`);
  }
  return ev;
}
const clampTime = t => { const d = new Date(t); return isNaN(d) || d > new Date() || Date.now() - d > 90 * 864e5 ? now() : d.toISOString(); };
/* Menyimpan jawaban (idempoten lewat client_id) dan, bila finish, menghitung bintang serta kemajuan. */
export function recordRun(sid, r, { via, meeting = null, finish = true }) {
  const st = get('SELECT * FROM students WHERE id=?', sid); if (!st) throw new Err(404, 'Siswa tidak ditemukan.');
  if (!st.consent_at) throw new Err(403, 'Menunggu persetujuan orang tua.', 'persetujuan');
  if (typeof r?.id !== 'string' || r.id.length < 5 || r.id.length > 90 || !Array.isArray(r.answers) || r.answers.length > 400) throw new Err(422, 'Data hasil belajar tidak sah.');
  const act = r.activity_id ? get('SELECT * FROM learning_activities WHERE id=?', r.activity_id) : null;
  if (r.activity_id && !act) throw new Err(404, 'Aktivitas tidak ditemukan.');
  if (act && via === 'mandiri' && act.day_id > st.unlocked_day) throw new Err(403, 'Petualangan ini belum terbuka.');
  return tx(() => {
    const old = get('SELECT * FROM activity_runs WHERE id=?', r.id);
    if (old && old.student_id !== sid) throw new Err(403, 'Data hasil belajar tidak sah.');
    if (old?.finished_at) return { id:r.id, stars:old.stars, repeat:true, events:[] };
    if (!old) insert('activity_runs', { id:r.id, student_id:sid, activity_id:act?.id ?? null, day:act?.day_id ?? null, via, meeting_id:meeting, started_at:clampTime(r.started_at) });
    for (const a of r.answers) {
      const q = get('SELECT q.*,a.id aid FROM questions q JOIN learning_activities a ON a.id=q.activity_id WHERE q.id=?', a.q);
      if (!q || (act && q.aid !== act.id)) throw new Err(422, 'Soal tidak cocok dengan aktivitas.');
      if (!q.scored) continue;
      // Soal pilihan dan susun dinilai ulang di server.
      const correct = ['pilih', 'susun'].includes(q.kind) ? String(a.given) === q.answer : !!a.correct;
      const attempt = Math.min(9, Math.max(1, a.attempt | 0));
      run('INSERT OR IGNORE INTO answers(client_id,run_id,student_id,question_id,skill,item,attempt,given,correct,hinted,ms,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', String(a.cid).slice(0, 80), r.id, sid, q.id, q.skill, String(a.item ?? q.item ?? '').slice(0, 120), attempt, String(a.given ?? '').slice(0, 300), correct ? 1 : 0, a.hinted ? 1 : 0, Math.min(6e5, Math.max(0, a.ms | 0)), clampTime(a.at));
    }
    if (!finish) { snapshot(sid); return { id:r.id }; }
    const g = all('SELECT question_id,item,MAX(CASE WHEN attempt=1 AND correct=1 THEN 1 ELSE 0 END) f,SUM(ms) ms FROM answers WHERE run_id=? GROUP BY question_id,item', r.id);
    const needQ = act ? get('SELECT COUNT(*) c FROM questions WHERE activity_id=? AND scored=1', act.id).c : 1, answered = new Set(g.map(x => x.question_id)).size;
    if (needQ && !answered) throw new Err(422, 'Aktivitas belum dikerjakan.');
    if (act && via === 'mandiri' && answered < needQ) throw new Err(422, 'Aktivitas belum selesai.');
    const total = g.length, first = g.reduce((t, x) => t + x.f, 0), acc = total ? first / total : 1, stars = acc >= .85 ? 3 : acc >= .6 ? 2 : 1, S = settings();
    run('UPDATE activity_runs SET finished_at=?,total=?,first_try=?,stars=?,ms=? WHERE id=?', clampTime(r.finished_at), total, first, stars, g.reduce((t, x) => t + x.ms, 0), r.id);
    let coins = 2;
    if (act) {
      const p = get('SELECT * FROM student_progress WHERE student_id=? AND activity_id=?', sid, act.id); coins += Math.max(0, stars - (p?.stars || 0)) * S.coins_per_star;
      run('INSERT INTO student_progress VALUES(?,?,1,?,?,?) ON CONFLICT DO UPDATE SET completions=completions+1,stars=MAX(stars,excluded.stars),best_acc=MAX(best_acc,excluded.best_acc),last_at=excluded.last_at', sid, act.id, stars, acc, now());
    }
    run('UPDATE students SET coins=coins+? WHERE id=?', coins, sid);
    snapshot(sid);
    const ev = [];
    if (award(sid, 'langkah_pertama')) ev.push({ type:'badge', badge:'langkah_pertama' });
    if (get('SELECT COUNT(*) c FROM answers WHERE student_id=? AND attempt>1 AND correct=1', sid).c >= 10 && award(sid, 'pantang_menyerah')) ev.push({ type:'badge', badge:'pantang_menyerah' });
    if (get('SELECT COUNT(DISTINCT substr(finished_at,1,10)) c FROM activity_runs WHERE student_id=?', sid).c >= 5 && award(sid, 'rajin_belajar')) ev.push({ type:'badge', badge:'rajin_belajar' });
    return { id:r.id, stars, coins, total, first, events:[...ev, ...advance(sid)] };
  });
}
export function summary(sid) {
  const s = get(`SELECT s.*,u.name,u.username,u.branch_id,u.active,b.name branch,c.name class_name,t.name class_tutor FROM students s JOIN users u ON u.id=s.id LEFT JOIN branches b ON b.id=u.branch_id LEFT JOIN classes c ON c.id=s.class_id LEFT JOIN users t ON t.id=c.tutor_id WHERE s.id=?`, sid);
  const days = all('SELECT d.id day,d.title,d.phase,COUNT(a.id) total,COUNT(p.activity_id) done,COALESCE(SUM(p.stars),0) stars FROM learning_days d JOIN learning_activities a ON a.day_id=d.id AND a.active=1 LEFT JOIN student_progress p ON p.activity_id=a.id AND p.student_id=? GROUP BY d.id', sid);
  const done = days.reduce((t, d) => t + d.done, 0), total = days.reduce((t, d) => t + d.total, 0);
  const agg = get('SELECT COUNT(*) runs,COALESCE(SUM(ms),0) ms,COUNT(DISTINCT substr(finished_at,1,10)) days,MAX(finished_at) last FROM activity_runs WHERE student_id=? AND finished_at IS NOT NULL', sid);
  const ans = get('SELECT COUNT(*) n,COALESCE(SUM(correct),0) ok,COALESCE(SUM(attempt=1),0) firsts,COALESCE(SUM(attempt=1 AND correct=1),0) first_ok FROM answers WHERE student_id=?', sid);
  return { student:{ id:s.id, name:s.name, nickname:s.nickname, username:s.username, birth_date:s.birth_date, avatar:s.avatar, photo_id:s.photo_id, branch:s.branch, class_name:s.class_name, class_id:s.class_id, start_day:s.start_day, unlocked_day:s.unlocked_day, level_locked:s.level_locked, coins:s.coins, consent_at:s.consent_at, consent_photo:s.consent_photo, completed_at:s.completed_at, active:s.active, phase:phaseOf(s.unlocked_day) },
    abjad:get('SELECT letters FROM student_letters WHERE student_id=?', sid)?.letters || '', skills:skillMap(sid), days, done, total, percent:Math.round(100 * done / total), stars:days.reduce((t, d) => t + d.stars, 0), activity:agg, answers:ans, today:dayStatus(sid, s.unlocked_day),
    badges:all('SELECT badge,created_at FROM achievements WHERE student_id=? ORDER BY created_at', sid),
    history:all('SELECT date,skill,score,level FROM skill_snapshots WHERE student_id=? ORDER BY date', sid), recommend:recommend(sid),
    initial:all(`SELECT skill,level,score,created_at FROM assessments WHERE student_id=? AND kind='awal' ORDER BY id DESC LIMIT 8`, sid),
    tutors:all(`SELECT id,name FROM users WHERE id IN(SELECT tutor_id FROM student_tutor WHERE student_id=? UNION SELECT c.tutor_id FROM students s JOIN classes c ON c.id=s.class_id WHERE s.id=?)`, sid, sid), parents:parentsOf(sid) };
}
