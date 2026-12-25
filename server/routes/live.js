// Mode Mengajar Bersama: tutor mengendalikan, proyektor dan perangkat anak mengikuti lewat Server-Sent Events.
import { Router } from 'express'; import { get, all, run } from '../db.js'; import { h, need, Err } from '../auth.js'; import { recordRun } from '../mastery.js';
export const r = Router(); const clients = new Map();
export function push(mid, event, data) { for (const c of clients.get(mid) || []) c.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
export const liveFor = sid => get('SELECT m.id,u.name tutor FROM meetings m JOIN attendance a ON a.meeting_id=m.id JOIN users u ON u.id=m.tutor_id WHERE a.student_id=? AND m.ended_at IS NULL ORDER BY m.id DESC LIMIT 1', sid) || null;
export function meetingFor(u, id) {
  const m = get('SELECT * FROM meetings WHERE id=?', id);
  const ok = m && (u.role === 'tutor' ? m.tutor_id === u.id : u.role === 'student' && get('SELECT 1 FROM attendance WHERE meeting_id=? AND student_id=?', m.id, u.id));
  if (!ok) throw new Err(404, 'Pertemuan tidak ditemukan.'); return m;
}
const view = (m, u) => ({ id:m.id, started_at:m.started_at, ended_at:m.ended_at, state:JSON.parse(m.state), students:all('SELECT s.id,s.nickname,s.avatar,s.unlocked_day,s.level_locked,a.status FROM attendance a JOIN students s ON s.id=a.student_id WHERE a.meeting_id=?', m.id).filter(s => u.role === 'tutor' || s.id === u.id) });
r.use(need('tutor', 'student'));
r.get('/:id', h(req => view(meetingFor(req.user, req.params.id), req.user)));
r.get('/:id/stream', h((req, res) => {
  const m = meetingFor(req.user, req.params.id);
  res.set({ 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache, no-transform', 'X-Accel-Buffering':'no', Connection:'keep-alive' }); res.flushHeaders();
  const c = { role:req.user.role, write:s => { res.write(s); res.flush?.(); } }; if (!clients.has(m.id)) clients.set(m.id, new Set()); clients.get(m.id).add(c);
  c.write(`event: state\ndata: ${m.state}\n\n`); const t = setInterval(() => c.write(': ping\n\n'), 20000);
  req.on('close', () => { clearInterval(t); clients.get(m.id)?.delete(c); });
}));
r.put('/:id/state', need('tutor'), h(req => {
  const m = meetingFor(req.user, req.params.id); if (m.ended_at) throw new Err(409, 'Pertemuan sudah selesai.');
  const b = req.body, s = { activity:Number(b.activity) || null, q:Math.max(0, b.q | 0), round:Math.max(0, b.round | 0), play:b.play | 0, instr:b.instr | 0, hint:!!b.hint, reveal:!!b.reveal, turn:Number(b.turn) || null };
  run('UPDATE meetings SET state=? WHERE id=?', JSON.stringify(s), m.id); push(m.id, 'state', s); return s;
}));
// Jawaban bisa dikirim dari perangkat anak atau dicatat tutor atas nama anak.
r.post('/:id/answer', h(req => {
  const m = meetingFor(req.user, req.params.id); if (m.ended_at) throw new Err(409, 'Pertemuan sudah selesai.');
  const sid = req.user.role === 'student' ? req.user.id : Number(req.body.student_id);
  if (!get('SELECT 1 FROM attendance WHERE meeting_id=? AND student_id=?', m.id, sid)) throw new Err(404, 'Siswa tidak ada di pertemuan ini.');
  const st = JSON.parse(m.state); if (!st.activity) throw new Err(409, 'Belum ada tantangan.');
  const id = `m${m.id}-${st.activity}-${st.round}-${sid}`;
  recordRun(sid, { id, activity_id:st.activity, started_at:new Date().toISOString(), answers:req.body.answers }, { via:'tutor', meeting:m.id, finish:false });
  push(m.id, 'answer', { student_id:sid, answers:req.body.answers.map(a => ({ q:a.q, correct:!!a.correct, given:a.given, attempt:a.attempt })) }); return { ok:1 };
}));
r.post('/:id/finish-activity', need('tutor'), h(req => {
  const m = meetingFor(req.user, req.params.id), st = JSON.parse(m.state), out = [];
  for (const x of all('SELECT * FROM activity_runs WHERE meeting_id=? AND id LIKE ? AND finished_at IS NULL', m.id, `m${m.id}-${st.activity}-${st.round}-%`)) if (get('SELECT 1 FROM answers WHERE run_id=?', x.id)) out.push({ student_id:x.student_id, ...recordRun(x.student_id, { id:x.id, activity_id:x.activity_id, finished_at:new Date().toISOString(), answers:[] }, { via:'tutor', meeting:m.id }) });
  push(m.id, 'done', out.map(o => ({ student_id:o.student_id, stars:o.stars }))); return out;
}));
