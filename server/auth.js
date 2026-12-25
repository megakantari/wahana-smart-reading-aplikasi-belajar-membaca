import crypto from 'node:crypto'; import { promisify } from 'node:util';
import { get, run, insert, now, all } from './db.js';
const scrypt = promisify(crypto.scrypt);
export async function hashPassword(p) { const salt = crypto.randomBytes(16); const h = await scrypt(p, salt, 64, { N:32768, r:8, p:1, maxmem:128 * 1024 * 1024 }); return `scrypt$${salt.toString('base64')}$${h.toString('base64')}`; }
export async function checkPassword(p, stored) { const [, s, h] = stored.split('$'); const a = await scrypt(p, Buffer.from(s, 'base64'), 64, { N:32768, r:8, p:1, maxmem:128 * 1024 * 1024 }); return crypto.timingSafeEqual(a, Buffer.from(h, 'base64')); }
const DUMMY = await hashPassword(crypto.randomUUID());
const th = t => crypto.createHash('sha256').update(t).digest('hex');
const COOKIE = 'wsr_sid', DAYS = { student:60, parent:30, tutor:14, admin:1 };
export class Err extends Error { constructor(status, msg, code) { super(msg); this.status = status; this.code = code; } }
export const h = f => (req, res, next) => Promise.resolve(f(req, res, next)).then(v => { if (v !== undefined && !res.headersSent) res.json(v); }).catch(next);

export function startSession(req, res, user) {
  const t = crypto.randomBytes(32).toString('base64url'), ms = DAYS[user.role] * 864e5;
  run('DELETE FROM sessions WHERE expires_at<?', now());
  insert('sessions', { token_hash:th(t), user_id:user.id, expires_at:new Date(Date.now() + ms).toISOString(), created_at:now() });
  res.cookie(COOKIE, t, { httpOnly:true, sameSite:'lax', secure:req.secure, maxAge:ms, path:'/' });
}
const token = req => (req.headers.cookie || '').split(/;\s*/).find(c => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
export const sessionHash = req => th(token(req) || '');
export function endSession(req, res) { const t = token(req); if (t) run('DELETE FROM sessions WHERE token_hash=?', th(t)); res.clearCookie(COOKIE, { path:'/' }); }
export function loadUser(req, _res, next) {
  const t = token(req);
  if (t) req.user = get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1', th(t), now());
  // Perlindungan CSRF: selain SameSite, setiap perubahan wajib membawa header khusus.
  if (!['GET', 'HEAD'].includes(req.method) && req.path.startsWith('/api/') && req.headers['x-wsr'] !== '1') return next(new Err(403, 'Permintaan tidak sah.'));
  next();
}
export const need = (...roles) => (req, _res, next) => {
  if (!req.user) return next(new Err(401, 'Silakan masuk dahulu.'));
  if (req.user.must_change) return next(new Err(403, 'Ganti kata sandi awal dahulu.', 'ganti_sandi'));
  if (roles.length && !roles.includes(req.user.role)) return next(new Err(403, 'Anda tidak punya akses ke bagian ini.'));
  next();
};
const ipHits = new Map();
setInterval(() => ipHits.clear(), 10 * 60e3).unref();
export async function login(req, username, password) {
  const n = (ipHits.get(req.ip) || 0) + 1; ipHits.set(req.ip, n);
  if (n > 100) throw new Err(429, 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
  const u = get('SELECT * FROM users WHERE username=?', String(username || '').trim()), bad = new Err(401, 'Nama pengguna atau kata sandi salah.');
  if (u?.locked_until > now()) throw new Err(429, 'Akun dikunci sementara karena terlalu sering salah. Coba lagi 10 menit lagi.');
  const ok = await checkPassword(String(password || '').slice(0, 200), u?.password_hash || DUMMY);
  if (!u) throw bad;
  if (!ok) { const f = u.failed + 1; run('UPDATE users SET failed=?, locked_until=? WHERE id=?', f >= 6 ? 0 : f, f >= 6 ? new Date(Date.now() + 6e5).toISOString() : null, u.id); throw bad; }
  if (!u.active) throw new Err(403, 'Akun ini dinonaktifkan. Hubungi admin Wahana Edukasi.');
  run('UPDATE users SET failed=0, locked_until=NULL, last_login=? WHERE id=?', now(), u.id);
  return u;
}
const TUTOR_SQL = `SELECT student_id AS id FROM student_tutor WHERE tutor_id=? UNION SELECT s.id FROM students s JOIN classes c ON c.id=s.class_id WHERE c.tutor_id=?`;
export const tutorStudentIds = id => all(TUTOR_SQL, id, id).map(r => r.id);
export function canSee(u, sid) {
  sid = Number(sid);
  if (u.role === 'admin') { const s = get('SELECT branch_id b FROM users WHERE id=? AND role=\'student\'', sid); return !!s && (!u.branch_id || s.b === u.branch_id); }
  if (u.role === 'tutor') return tutorStudentIds(u.id).includes(sid);
  if (u.role === 'parent') return !!get('SELECT 1 FROM student_parent WHERE parent_id=? AND student_id=?', u.id, sid);
  return u.id === sid;
}
export const own = (req, _res, next) => canSee(req.user, req.params.sid) ? next() : next(new Err(404, 'Siswa tidak ditemukan.'));

/* validasi sederhana: skema {field: [jenis, opsi]} */
export function valid(body, schema) {
  const out = {}, bad = {};
  for (const [k, [type, o = {}]] of Object.entries(schema)) {
    let v = body?.[k];
    if (v === undefined || v === null || v === '') { if (o.req) bad[k] = `${o.label || k} wajib diisi.`; else if (v !== undefined) out[k] = o.def ?? (type === 'text' ? '' : null); continue; }
    if (type === 'text') { v = String(v).trim(); if (v.length < (o.min || 0)) bad[k] = `${o.label || k} minimal ${o.min} karakter.`; if (v.length > (o.max || 200)) bad[k] = `${o.label || k} terlalu panjang.`; if (o.re && !o.re.test(v)) bad[k] = o.msg || `${o.label || k} tidak sesuai format.`; }
    else if (type === 'int') { v = Number(v); if (!Number.isInteger(v) || v < (o.min ?? -1e9) || v > (o.max ?? 1e9)) bad[k] = `${o.label || k} harus angka ${o.min ?? ''}–${o.max ?? ''}.`; }
    else if (type === 'bool') v = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
    else if (type === 'ids') { v = [...new Set([].concat(v).map(Number))]; if (v.some(x => !Number.isInteger(x))) bad[k] = 'Pilihan tidak sah.'; }
    else if (type === 'date') { if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v))) bad[k] = `${o.label || k} bukan tanggal yang sah.`; }
    else if (type === 'time') { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) bad[k] = `${o.label || k} bukan jam yang sah.`; }
    out[k] = v;
  }
  if (Object.keys(bad).length) { const e = new Err(422, Object.values(bad)[0]); e.fields = bad; throw e; }
  return out;
}
