// Membuat apps-script/Materi.gs dari kurikulum: hanya data yang dibutuhkan server untuk menilai jawaban.
import fs from 'node:fs'; import { PROGRAM } from '../shared/curriculum.js'; import { SKILLS, LEVELS, PHASES, PHASE_BADGE, BADGES, COLLECTION, FREE_AVATARS } from '../shared/vocab.js';
const J = JSON.stringify, acts = PROGRAM.flatMap(d => d.activities.map(a => [d.day, a.type, a.title, a.instruction, a.questions.map(q => [q.kind, q.skill, q.item, q.scored, q.ans ?? null])]));
const src = `// DIBUAT OTOMATIS oleh tools/build-materi.mjs. Jangan diubah manual.
// Isi: aturan kemampuan, lencana, dan kunci jawaban program 32 hari.
const SKILLS = ${J(SKILLS)};
const LEVELS = ${J(LEVELS)};
const PHASES = ${J(PHASES)};
const PHASE_BADGE = ${J(PHASE_BADGE)};
const BADGES = ${J(BADGES)};
const COLLECTION = ${J(COLLECTION)};
const FREE_AVATARS = ${J(FREE_AVATARS)};
const PROGRAM_HARI = ${J(PROGRAM.map(d => [d.day, d.phase, d.title, d.focus]))};
// [hari, jenis, judul, instruksi, [[bentuk, kemampuan, isi, dinilai, jawaban], ...]]
const PROGRAM_TANTANGAN = [
${acts.map(a => J(a)).join(',\n')}
];
`;
fs.writeFileSync(new URL('../apps-script/Materi.gs', import.meta.url), src); console.log('Materi.gs', acts.length, 'tantangan', Math.round(src.length / 1024) + ' KB');
