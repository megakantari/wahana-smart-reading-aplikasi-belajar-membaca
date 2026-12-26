import Database from 'better-sqlite3';
import fs from 'node:fs'; import path from 'node:path';
import { PROGRAM, allAudioKeys } from '../shared/curriculum.js';
import { WAWA_KEYS, audioFile, spoken } from '../shared/keys.js';
import { VOCAB } from '../shared/vocab.js';

export const DATA = path.resolve(process.env.DATA_DIR || 'data');
export const MEDIA = path.join(DATA, 'media'), BACKUPS = path.join(DATA, 'backups');
for (const d of [DATA, MEDIA, BACKUPS]) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
export const db = new Database(path.join(DATA, 'wahana.db'));
db.pragma('journal_mode = WAL'); db.pragma('foreign_keys = ON'); db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS branches(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, address TEXT DEFAULT '', phone TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN('admin','tutor','parent','student')), name TEXT NOT NULL, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT DEFAULT '', email TEXT DEFAULT '', password_hash TEXT NOT NULL, branch_id INTEGER REFERENCES branches(id), active INTEGER NOT NULL DEFAULT 1, must_change INTEGER NOT NULL DEFAULT 0,
  settings TEXT NOT NULL DEFAULT '{}', failed INTEGER NOT NULL DEFAULT 0, locked_until TEXT, last_login TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tutors(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, specialization TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS parents(user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, address TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS classes(id INTEGER PRIMARY KEY, name TEXT NOT NULL, branch_id INTEGER NOT NULL REFERENCES branches(id), tutor_id INTEGER REFERENCES users(id) ON DELETE SET NULL, capacity INTEGER NOT NULL DEFAULT 10, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, nickname TEXT NOT NULL, birth_date TEXT, avatar TEXT NOT NULL DEFAULT 'lebah', photo_id INTEGER, class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
  start_day INTEGER NOT NULL DEFAULT 1, unlocked_day INTEGER NOT NULL DEFAULT 1, level_locked INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0, collection TEXT NOT NULL DEFAULT '[]',
  consent_at TEXT, consent_by TEXT, consent_photo INTEGER NOT NULL DEFAULT 0, completed_at TEXT);
CREATE TABLE IF NOT EXISTS student_parent(student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, parent_id INTEGER REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(student_id,parent_id));
CREATE TABLE IF NOT EXISTS student_tutor(student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, tutor_id INTEGER REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(student_id,tutor_id));
CREATE TABLE IF NOT EXISTS learning_programs(id INTEGER PRIMARY KEY, name TEXT NOT NULL, days INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS learning_days(id INTEGER PRIMARY KEY, program_id INTEGER NOT NULL REFERENCES learning_programs(id), phase INTEGER NOT NULL, title TEXT NOT NULL, focus TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS learning_activities(id INTEGER PRIMARY KEY, day_id INTEGER NOT NULL REFERENCES learning_days(id), pos INTEGER NOT NULL, type TEXT NOT NULL, title TEXT NOT NULL, instruction TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, custom INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS questions(id INTEGER PRIMARY KEY, activity_id INTEGER NOT NULL REFERENCES learning_activities(id) ON DELETE CASCADE, pos INTEGER NOT NULL, kind TEXT NOT NULL, skill TEXT NOT NULL, item TEXT, scored INTEGER NOT NULL, answer TEXT, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activity_runs(id TEXT PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, activity_id INTEGER REFERENCES learning_activities(id) ON DELETE CASCADE, day INTEGER, via TEXT NOT NULL, meeting_id INTEGER, started_at TEXT, finished_at TEXT, total INTEGER DEFAULT 0, first_try INTEGER DEFAULT 0, stars INTEGER DEFAULT 0, ms INTEGER DEFAULT 0);
CREATE INDEX IF NOT EXISTS ix_runs ON activity_runs(student_id, finished_at);
CREATE TABLE IF NOT EXISTS answers(id INTEGER PRIMARY KEY, client_id TEXT NOT NULL UNIQUE, run_id TEXT NOT NULL REFERENCES activity_runs(id) ON DELETE CASCADE, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE, skill TEXT NOT NULL, item TEXT, attempt INTEGER NOT NULL, given TEXT, correct INTEGER NOT NULL, hinted INTEGER NOT NULL DEFAULT 0, ms INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_ans ON answers(student_id, skill, created_at);
CREATE TABLE IF NOT EXISTS student_progress(student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, activity_id INTEGER REFERENCES learning_activities(id) ON DELETE CASCADE, completions INTEGER NOT NULL DEFAULT 0, stars INTEGER NOT NULL DEFAULT 0, best_acc REAL NOT NULL DEFAULT 0, last_at TEXT, PRIMARY KEY(student_id,activity_id));
CREATE TABLE IF NOT EXISTS student_letters(student_id INTEGER PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE, letters TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS skill_snapshots(student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, date TEXT, skill TEXT, score REAL, level INTEGER, n INTEGER, PRIMARY KEY(student_id,date,skill));
CREATE TABLE IF NOT EXISTS assessments(id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, kind TEXT NOT NULL CHECK(kind IN('awal','tutor')), skill TEXT NOT NULL, level INTEGER, score REAL, note TEXT DEFAULT '', tutor_id INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS schedules(id INTEGER PRIMARY KEY, branch_id INTEGER REFERENCES branches(id), tutor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, class_id INTEGER REFERENCES classes(id) ON DELETE CASCADE, student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, note TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'terjadwal');
CREATE TABLE IF NOT EXISTS meetings(id INTEGER PRIMARY KEY, tutor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, schedule_id INTEGER REFERENCES schedules(id) ON DELETE SET NULL, started_at TEXT NOT NULL, ended_at TEXT, state TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS attendance(meeting_id INTEGER REFERENCES meetings(id) ON DELETE CASCADE, student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'hadir', PRIMARY KEY(meeting_id,student_id));
CREATE TABLE IF NOT EXISTS tutor_notes(id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, tutor_id INTEGER REFERENCES users(id) ON DELETE SET NULL, meeting_id INTEGER REFERENCES meetings(id) ON DELETE SET NULL, summary TEXT NOT NULL, strengths TEXT DEFAULT '', needs TEXT DEFAULT '', home TEXT DEFAULT '', score INTEGER, shared INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS media(id INTEGER PRIMARY KEY, student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, uploader_id INTEGER REFERENCES users(id) ON DELETE SET NULL, kind TEXT NOT NULL, file TEXT NOT NULL, mime TEXT NOT NULL, caption TEXT DEFAULT '', shared INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS achievements(student_id INTEGER REFERENCES students(id) ON DELETE CASCADE, badge TEXT, created_at TEXT NOT NULL, PRIMARY KEY(student_id,badge));
CREATE TABLE IF NOT EXISTS audio_assets(id INTEGER PRIMARY KEY, key TEXT NOT NULL, voice TEXT NOT NULL, text TEXT NOT NULL, file TEXT, source TEXT NOT NULL DEFAULT 'bawaan', updated_at TEXT, UNIQUE(key,voice));
CREATE TABLE IF NOT EXISTS image_assets(key TEXT PRIMARY KEY, file TEXT, source TEXT NOT NULL DEFAULT 'bawaan', updated_at TEXT);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, body TEXT DEFAULT '', link TEXT DEFAULT '', read_at TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE, parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, tutor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, sender_id INTEGER NOT NULL, body TEXT NOT NULL, read_at TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit_logs(id INTEGER PRIMARY KEY, user_id INTEGER, user_name TEXT, branch_id INTEGER, action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT, detail TEXT DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS app_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);

export const DEFAULTS = { org_name:'Wahana Edukasi', timezone:'Asia/Jakarta', pass_accuracy:60, pass_activities:80, level_mulai:50, level_sesuai:70, level_mahir:90, min_answers:5, coins_per_star:5 };
export function settings() { const s = { ...DEFAULTS }; for (const r of db.prepare('SELECT * FROM app_settings').all()) if (r.key in s) s[r.key] = JSON.parse(r.value); return s; }
export const now = () => new Date().toISOString();
export const localDate = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: settings().timezone }).format(new Date(d));
export const get = (sql, ...a) => db.prepare(sql).get(...a);
export const all = (sql, ...a) => db.prepare(sql).all(...a);
export const run = (sql, ...a) => db.prepare(sql).run(...a);
export const tx = f => db.transaction(f)();
export function insert(table, o) { const k = Object.keys(o); return Number(run(`INSERT INTO ${table}(${k.join(',')}) VALUES(${k.map(() => '?').join(',')})`, ...Object.values(o)).lastInsertRowid); }
export function update(table, id, o) { const k = Object.keys(o); if (k.length) run(`UPDATE ${table} SET ${k.map(x => x + '=?').join(',')} WHERE id=?`, ...Object.values(o), id); }
export const notify = (user_id, title, body = '', link = '') => insert('notifications', { user_id, title, body, link, created_at: now() });
export const parentsOf = sid => all('SELECT u.id,u.name FROM student_parent sp JOIN users u ON u.id=sp.parent_id WHERE sp.student_id=? AND u.active=1', sid);
export const audit = (u, action, entity, entity_id, detail = '') => insert('audit_logs', { user_id: u?.id ?? null, user_name: u?.name ?? 'Sistem', branch_id: u?.branch_id ?? null, action, entity, entity_id: String(entity_id ?? ''), detail: typeof detail === 'string' ? detail : JSON.stringify(detail), created_at: now() });

if (!get('SELECT id FROM learning_programs')) tx(() => {
  const p = insert('learning_programs', { name:'Petualangan Membaca 32 Hari', days:32 });
  for (const d of PROGRAM) {
    insert('learning_days', { id:d.day, program_id:p, phase:d.phase, title:d.title, focus:d.focus });
    d.activities.forEach((a, i) => {
      const aid = insert('learning_activities', { day_id:d.day, pos:i + 1, type:a.type, title:a.title, instruction:a.instruction });
      a.questions.forEach((q, j) => { const { kind, skill, item, scored, ...rest } = q; insert('questions', { activity_id:aid, pos:j + 1, kind, skill, item, scored, answer:q.ans ?? null, payload:JSON.stringify(rest) }); });
    });
  }
});
tx(() => {
  const ins = db.prepare('INSERT OR IGNORE INTO audio_assets(key,voice,text) VALUES(?,?,?)');
  for (const k of allAudioKeys()) for (const v of ['lala', 'bimo']) ins.run(k, v, spoken(k));
  for (const k of WAWA_KEYS) ins.run(k, 'wawa', spoken(k));
  const im = db.prepare('INSERT OR IGNORE INTO image_assets(key) VALUES(?)'); Object.keys(VOCAB).forEach(w => im.run(w));
});
export const audioName = audioFile;

export async function backup() {
  const f = `wahana-${new Date().toISOString().replace(/[:.]/g, '-')}.db`; await db.backup(path.join(BACKUPS, f));
  fs.readdirSync(BACKUPS).filter(x => x.endsWith('.db')).sort().slice(0, -14).forEach(x => fs.unlinkSync(path.join(BACKUPS, x)));
  return f;
}
