/**
 * WAHANA SMART READING – server Google Apps Script
 * Data disimpan di Google Spreadsheet, foto dan rekaman di folder Google Drive privat.
 *
 * Cara pakai singkat (lengkapnya di PANDUAN-APPS-SCRIPT.md):
 *  1. Isi SPREADSHEET_ID di bawah, lalu tempel berkas ini dan Materi.gs ke proyek Apps Script.
 *     (Berkas siap tempel dari `npm run kode:gas -- ID` sudah berisi keduanya.)
 *  2. Jalankan fungsi siapkan() satu kali, izinkan aksesnya, lalu salin KODE PENYIAPAN dari log.
 *  3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone.
 *  4. Tempel alamat /exec ke berkas config.js di GitHub.
 */
const SPREADSHEET_ID = 'TEMPEL_ID_SPREADSHEET_DI_SINI';

const BAWAAN = { org_name:'Wahana Edukasi', timezone:'Asia/Jakarta', pass_accuracy:60, pass_activities:80, level_mulai:50, level_sesuai:70, level_mahir:90, min_answers:5, coins_per_star:5 };
const LAMA_SESI = { student:60, parent:30, tutor:14, admin:1 }; // hari
const PUTARAN_SANDI = 30000, BATAS_BERKAS = 8 * 1024 * 1024, BATAS_SEL = 49000;

/* =====================================================================
 * 1. TABEL (satu tabel = satu sheet)
 * Tanda di belakang nama kolom: :i angka, :j JSON, :t teks yang boleh kosong
 * ===================================================================== */
const TABEL = {
  Cabang:'id:i name address phone active:i',
  Pengguna:'id:i role name username phone email password_hash branch_id:i active:i must_change:i settings:j failed:i locked_until:t last_login:t created_at specialization',
  Sesi:'id user_id:i expires_at created_at',
  Kelas:'id:i name branch_id:i tutor_id:i capacity:i active:i',
  Siswa:'id:i nickname birth_date:t avatar photo_id:i class_id:i start_day:i unlocked_day:i level_locked:i coins:i collection:j consent_at:t consent_by:t consent_photo:i completed_at:t parents:j tutors:j',
  Belajar:'id:i progress:j recent:j breadth:j weak:j history:j badges:j stats:j',
  Aktivitas:'id student_id:i activity_id:i day:i via meeting_id:i started_at finished_at:t total:i first_try:i stars:i ms:i answers:j',
  Penilaian:'id:i student_id:i kind skill level:i score:i note tutor_id:i created_at',
  Jadwal:'id:i branch_id:i tutor_id:i class_id:i student_id:i date start_time end_time note status',
  Pertemuan:'id:i tutor_id:i schedule_id:i started_at ended_at:t state:j attendance:j',
  Catatan:'id:i student_id:i tutor_id:i meeting_id:i summary strengths needs home score:i shared:i created_at',
  Berkas:'id:i student_id:i uploader_id:i kind file mime caption shared:i created_at',
  Notifikasi:'id:i user_id:i title body link read_at:t created_at',
  Pesan:'id:i student_id:i parent_id:i tutor_id:i sender_id:i body read_at:t created_at',
  Hari:'id:i title focus',
  Tantangan:'id:i day_id:i pos:i type title instruction active:i custom:i questions:j',
  Audio:'id key voice text file:t source updated_at:t',
  Gambar:'id file:t updated_at:t',
  Pengaturan:'id value:j',
  Riwayat:'id:i user_id:i user_name branch_id:i action entity entity_id detail created_at'
};
const KOLOM = {};
Object.keys(TABEL).forEach(n => { KOLOM[n] = TABEL[n].split(' ').map(c => { const p = c.split(':'); return { n:p[0], t:p[1] || 's' }; }); });

let _ss, _muat = {}, _terkunci = false, _kunci = null, _versi = null, _urut = null, _set = null, _akt = null, _sesudah = [], _acts = null;
function mulaiPermintaan_() { _ss = null; _muat = {}; _terkunci = false; _kunci = null; _versi = null; _urut = null; _set = null; _akt = null; _sesudah = []; _acts = null; }
const buku_ = () => _ss || (_ss = SpreadsheetApp.openById(SPREADSHEET_ID));
const tembolok_ = () => CacheService.getScriptCache();
const properti_ = () => PropertiesService.getScriptProperties();
function lembar_(n) { const s = buku_().getSheetByName(n); if (!s) throw galat_(500, 'Sheet "' + n + '" belum ada. Jalankan fungsi siapkan() di Apps Script.'); return s; }

function baca_(v, t) {
  if (v instanceof Date) v = v.toISOString();
  if (typeof v === 'string' && v.charCodeAt(0) === 0x200B) v = v.slice(1);
  if (v === '' || v === null || v === undefined) return t === 's' ? '' : null;
  if (t === 'i') { const x = Number(v === true ? 1 : v === false ? 0 : v); return isNaN(x) ? null : x; }
  if (t === 'j') { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch (e) { return null; } }
  return String(v);
}
// Karakter pembuka rumus diberi penanda tak terlihat supaya isian pengguna tidak pernah menjadi rumus.
function tulis_(v, t) {
  if (v === null || v === undefined) return '';
  const s = t === 'j' ? JSON.stringify(v) : String(v);
  if (s.length > BATAS_SEL) throw galat_(413, 'Data terlalu panjang untuk disimpan.');
  return /^[=+'\u200B]/.test(s) ? '\u200B' + s : s;
}
const dariBaris_ = (n, r, no) => { const o = { _r:no }; KOLOM[n].forEach((c, i) => { o[c.n] = baca_(r[i], c.t); }); return o; };
const keBaris_ = (n, o) => KOLOM[n].map(c => tulis_(o[c.n], c.t));

/* Versi tabel: isi tembolok hanya dipakai bila versinya masih sama, jadi tidak pernah tertinggal dari sheet. */
function versi_() { if (!_versi) { const t = tembolok_().get('versi'); if (t) _versi = JSON.parse(t); else { _versi = { x:Utilities.getUuid().slice(0, 8) }; tembolok_().put('versi', JSON.stringify(_versi), 21600); } } return _versi; }
const kunciTabel_ = n => 'tbl|' + n + '|' + versi_().x + '|' + (versi_()[n] || 0);

function tabel_(n) {
  if (_muat[n]) return _muat[n];
  let rows = null, kc = null;
  if (!_terkunci) { kc = kunciTabel_(n); const c = tembolok_().get(kc); if (c) rows = JSON.parse(c); }
  if (!rows) {
    const s = lembar_(n), akhir = s.getLastRow(), w = KOLOM[n].length;
    rows = akhir < 2 ? [] : s.getRange(2, 1, akhir - 1, w).getValues().map((r, i) => r[0] === '' ? null : dariBaris_(n, r, i + 2)).filter(Boolean);
    if (kc) { const t = JSON.stringify(rows); if (t.length < 95000) tembolok_().put(kc, t, 600); }
  }
  return (_muat[n] = { rows:rows, peta:new Map(rows.map(r => [String(r.id), r])), ubah:new Set(), baru:[], hapus:[] });
}
const semua_ = (n, f) => f ? tabel_(n).rows.filter(f) : tabel_(n).rows.slice();
const ambil_ = (n, id) => tabel_(n).peta.get(String(id)) || null;
const cari_ = (n, f) => tabel_(n).rows.find(f) || null;
function idBaru_(n) {
  if (!_urut) _urut = JSON.parse(properti_().getProperty('URUT') || '{}');
  const maks = tabel_(n).rows.reduce((m, r) => Math.max(m, r.id), n === 'Tantangan' ? 1000 : 0); // tantangan buatan mulai dari 1001
  return (_urut[n] = Math.max(_urut[n] || 0, maks) + 1);
}
function wajibKunci_() { if (!_terkunci) throw new Error('Menulis tanpa kunci.'); }
function tambah_(n, o) { wajibKunci_(); const t = tabel_(n), b = {}; KOLOM[n].forEach(c => { b[c.n] = o[c.n] === undefined ? (c.t === 's' ? '' : null) : o[c.n]; }); if (b.id === null || b.id === '') b.id = idBaru_(n); t.rows.push(b); t.peta.set(String(b.id), b); t.baru.push(b); return b; }
function ubah_(n, o, p) { wajibKunci_(); Object.assign(o, p); if (o._r) tabel_(n).ubah.add(o); return o; }
function hapus_(n, f) { wajibKunci_(); const t = tabel_(n), out = t.rows.filter(f); if (!out.length) return 0; const s = new Set(out); t.rows = t.rows.filter(r => !s.has(r)); out.forEach(r => { t.peta.delete(String(r.id)); t.ubah.delete(r); if (r._r) t.hapus.push(r._r); }); t.baru = t.baru.filter(r => !s.has(r)); return out.length; }

/* Mengunci agar dua permintaan tidak menulis bersamaan. Data dibaca ulang setelah kunci didapat. */
function kunci_() {
  if (_terkunci) return; _kunci = LockService.getScriptLock();
  if (!_kunci.tryLock(25000)) { _kunci = null; throw galat_(503, 'Server sedang sibuk. Coba lagi sebentar.'); }
  _terkunci = true; _muat = {}; _versi = null; _set = null; _akt = null; _acts = null;
}
const hurufKolom_ = n => { let s = ''; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
function tulisBaris_(s, n, rows) { // rows: [[nomor, isi]]; baris berurutan ditulis sekaligus
  rows.sort((a, b) => a[0] - b[0]); const w = KOLOM[n].length;
  for (let i = 0; i < rows.length;) { let j = i + 1; while (j < rows.length && rows[j][0] === rows[j - 1][0] + 1) j++; s.getRange(rows[i][0], 1, j - i, w).setNumberFormat('@').setValues(rows.slice(i, j).map(r => r[1])); i = j; }
}
function tambahBaris_(s, n, isi) { const no = Math.max(1, s.getLastRow()) + 1, butuh = no + isi.length - 1 - s.getMaxRows(); if (butuh > 0) s.insertRowsAfter(s.getMaxRows(), butuh + 200); tulisBaris_(s, n, isi.map((x, i) => [no + i, x])); }
/* Semua perubahan ditulis di akhir. Bila ada kesalahan sebelum ini, tidak ada yang tersimpan setengah jadi. */
function simpan_() {
  if (!_terkunci) return; const berubah = [];
  const siap = Object.keys(_muat).map(n => { const t = _muat[n]; return { n:n, t:t, ubah:Array.from(t.ubah).map(o => [o._r, keBaris_(n, o)]), baru:t.baru.map(o => keBaris_(n, o)) }; }).filter(x => x.ubah.length || x.baru.length || x.t.hapus.length);
  const akt = _akt ? _akt.siap() : null;
  if (_urut && siap.some(x => x.baru.length)) properti_().setProperty('URUT', JSON.stringify(_urut));
  siap.forEach(x => { const s = lembar_(x.n); if (x.ubah.length) tulisBaris_(s, x.n, x.ubah); if (x.t.hapus.length) kosongkan_(s, x.n, x.t.hapus); if (x.baru.length) tambahBaris_(s, x.n, x.baru); berubah.push(x.n); });
  if (akt) akt();
  if (berubah.length) { SpreadsheetApp.flush(); const v = versi_(); berubah.forEach(n => { v[n] = Utilities.getUuid().slice(0, 8); }); tembolok_().put('versi', JSON.stringify(v), 21600); }
  _sesudah.forEach(f => f());
}
function kosongkan_(s, n, nomor) { const k = hurufKolom_(KOLOM[n].length); s.getRangeList(nomor.map(r => 'A' + r + ':' + k + r)).clearContent(); }

/* Aktivitas bisa puluhan ribu baris, jadi tidak pernah dibaca seluruhnya beserta jawabannya. */
function akt_() {
  if (_akt) return _akt;
  const n = 'Aktivitas', s = lembar_(n), w = KOLOM[n].length, ada = new Map(), ubah = new Set(), baru = []; let nomor = null;
  const no = () => { if (!nomor) { nomor = new Map(); const a = s.getLastRow(); if (a > 1) s.getRange(2, 1, a - 1, 1).getValues().forEach((r, i) => { if (r[0] !== '') nomor.set(String(baca_(r[0], 's')), i + 2); }); } return nomor; };
  return (_akt = {
    ambil:id => { if (ada.has(id)) return ada.get(id); const r = no().get(id); if (!r) return null; const o = dariBaris_(n, s.getRange(r, 1, 1, w).getValues()[0], r); ada.set(id, o); return o; },
    tambah:o => { wajibKunci_(); ada.set(o.id, o); baru.push(o); return o; },
    ubah:o => { wajibKunci_(); if (o._r) ubah.add(o); },
    // tanpa kolom jawaban; batas = jumlah baris terakhir yang dibaca
    ringkas:batas => { const a = s.getLastRow(); if (a < 2) return []; const m = batas ? Math.max(2, a - batas + 1) : 2; return s.getRange(m, 1, a - m + 1, w - 1).getValues().map((r, i) => r[0] === '' ? null : dariBaris_(n, r, m + i)).filter(Boolean); },
    hapusSiswa:sid => { const r = _akt.ringkas().filter(x => x.student_id === sid).map(x => x._r); if (r.length) _sesudah.push(() => kosongkan_(s, n, r)); },
    siap:() => { const u = Array.from(ubah).map(o => [o._r, keBaris_(n, o)]), b = baru.map(o => keBaris_(n, o)); return () => { if (u.length) tulisBaris_(s, n, u); if (b.length) tambahBaris_(s, n, b); }; }
  });
}

/* =====================================================================
 * 2. PEMBANTU
 * ===================================================================== */
function galat_(status, pesan, kode, fields) { const e = new Error(pesan); e.status = status; e.kode = kode; e.fields = fields; return e; }
const kini_ = () => new Date().toISOString();
const tanggal_ = d => Utilities.formatDate(d ? new Date(d) : new Date(), setelan_().timezone, 'yyyy-MM-dd');
function setelan_() { if (!_set) { _set = Object.assign({}, BAWAAN); semua_('Pengaturan').forEach(r => { if (r.id in BAWAAN && r.value !== null) _set[r.id] = r.value; }); } return _set; }
const bersih_ = o => { const x = Object.assign({}, o); delete x._r; return x; };
const pilih_ = (o, k) => { const x = {}; k.split(' ').forEach(f => { x[f] = o[f]; }); return x; };
const urut_ = (a, f) => a.sort((x, y) => { const p = f(x), q = f(y); return p < q ? -1 : p > q ? 1 : 0; });
const turun_ = (a, f) => a.sort((x, y) => { const p = f(x), q = f(y); return p > q ? -1 : p < q ? 1 : 0; });
const acak_ = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
const fase_ = d => PHASES[Math.min(7, Math.ceil(d / 4) - 1)];
const nama_ = id => { const u = id ? ambil_('Pengguna', id) : null; return u ? u.name : null; };
const beritahu_ = (uid, title, body, link) => tambah_('Notifikasi', { user_id:uid, title:title, body:body || '', link:link || '', created_at:kini_() });
const catat_ = (u, action, entity, id, detail) => tambah_('Riwayat', { user_id:u ? u.id : null, user_name:u ? u.name : 'Sistem', branch_id:u ? u.branch_id : null, action:action, entity:entity, entity_id:String(id === undefined || id === null ? '' : id), detail:typeof detail === 'string' ? detail : detail ? JSON.stringify(detail) : '', created_at:kini_() });
const ortuDari_ = sid => { const s = ambil_('Siswa', sid); return (s && s.parents || []).map(p => ambil_('Pengguna', p)).filter(p => p && p.active); };

/* validasi formulir: {kolom: [jenis, opsi]} */
function sah_(body, skema) {
  const out = {}, bad = {}; body = body || {};
  Object.keys(skema).forEach(k => {
    const type = skema[k][0], o = skema[k][1] || {}, L = o.label || k; let v = body[k];
    if (v === undefined || v === null || v === '') { if (o.req) bad[k] = L + ' wajib diisi.'; else if (v !== undefined) out[k] = o.def !== undefined ? o.def : type === 'text' ? '' : null; return; }
    if (type === 'text') { v = String(v).trim(); if (v.length < (o.min || 0)) bad[k] = L + ' minimal ' + o.min + ' karakter.'; if (v.length > (o.max || 200)) bad[k] = L + ' terlalu panjang.'; if (o.re && !o.re.test(v)) bad[k] = o.msg || L + ' tidak sesuai format.'; if (o.req && !v) bad[k] = L + ' wajib diisi.'; }
    else if (type === 'int') { v = Number(v); const a = o.min === undefined ? -1e9 : o.min, z = o.max === undefined ? 1e9 : o.max; if (!Number.isInteger(v) || v < a || v > z) bad[k] = L + ' harus angka ' + (o.min === undefined ? '' : o.min) + '–' + (o.max === undefined ? '' : o.max) + '.'; }
    else if (type === 'bool') v = v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
    else if (type === 'ids') { v = Array.from(new Set([].concat(v).map(Number))); if (v.some(x => !Number.isInteger(x))) bad[k] = 'Pilihan tidak sah.'; }
    else if (type === 'date') { if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(Date.parse(v))) bad[k] = L + ' bukan tanggal yang sah.'; }
    else if (type === 'time') { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) bad[k] = L + ' bukan jam yang sah.'; }
    out[k] = v;
  });
  const e = Object.keys(bad); if (e.length) throw galat_(422, bad[e[0]], undefined, bad); return out;
}

/* =====================================================================
 * 3. KATA SANDI & SESI
 * PBKDF2-HMAC-SHA256 dengan garam acak; kata sandi asli tidak pernah disimpan.
 * ===================================================================== */
const K256 = new Int32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const W256 = new Int32Array(64), IV256 = [0x6a09e667,0xbb67ae85|0,0x3c6ef372,0xa54ff53a|0,0x510e527f,0x9b05688c|0,0x1f83d9ab,0x5be0cd19];
function blok256_(h, m, out) { // h: 8 kata awal, m: 16 kata pesan
  const W = W256, K = K256; for (let i = 0; i < 16; i++) W[i] = m[i];
  for (let i = 16; i < 64; i++) { const x = W[i - 15], y = W[i - 2]; W[i] = (W[i - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + W[i - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10)) | 0; }
  let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], q = h[7];
  for (let i = 0; i < 64; i++) { const t = (q + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + K[i] + W[i]) | 0, u = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c)) | 0; q = g; g = f; f = e; e = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0; }
  out[0] = (h[0] + a) | 0; out[1] = (h[1] + b) | 0; out[2] = (h[2] + c) | 0; out[3] = (h[3] + d) | 0; out[4] = (h[4] + e) | 0; out[5] = (h[5] + f) | 0; out[6] = (h[6] + g) | 0; out[7] = (h[7] + q) | 0;
}
const bita_ = s => Utilities.newBlob(String(s)).getBytes().map(b => b & 255);
const keKata_ = b => { const w = new Int32Array(Math.ceil(b.length / 4)); b.forEach((x, i) => { w[i >> 2] |= x << (24 - 8 * (i % 4)); }); return w; };
const hex_ = w => Array.from(w).map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
const cerna_ = s => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
function turunan_(sandi, garamHex, putaran) {
  let k = bita_(sandi); if (k.length > 64) k = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sandi, Utilities.Charset.UTF_8).map(b => b & 255);
  while (k.length < 64) k.push(0); const I = new Int32Array(8), O = new Int32Array(8); blok256_(IV256, keKata_(k.map(x => x ^ 0x36)), I); blok256_(IV256, keKata_(k.map(x => x ^ 0x5c)), O);
  const g = garamHex.match(/../g).map(x => parseInt(x, 16)).concat([0, 0, 0, 1]), m = new Int32Array(16); g.push(128); while (g.length < 60) g.push(0); keKata_(g).forEach((x, i) => { m[i] = x; }); m[15] = (64 + garamHex.length / 2 + 4) * 8;
  const u = new Int32Array(16), t = new Int32Array(8), s = new Int32Array(8); blok256_(I, m, s);
  const luar = () => { for (let i = 0; i < 8; i++) u[i] = s[i]; u[8] = -2147483648; for (let i = 9; i < 15; i++) u[i] = 0; u[15] = 768; };
  luar(); blok256_(O, u, s); for (let i = 0; i < 8; i++) t[i] = s[i];
  for (let n = 1; n < putaran; n++) { luar(); blok256_(I, u, s); luar(); blok256_(O, u, s); for (let i = 0; i < 8; i++) t[i] ^= s[i]; }
  return hex_(t);
}
function sandiBaru_(p) { const g = Utilities.getUuid().replace(/-/g, ''); return 'pbkdf2$' + PUTARAN_SANDI + '$' + g + '$' + turunan_(p, g, PUTARAN_SANDI); }
function sandiCocok_(p, simpanan) { const x = String(simpanan || 'pbkdf2$' + PUTARAN_SANDI + '$00000000000000000000000000000000$-').split('$'), h = turunan_(String(p), x[2], Number(x[1])); let beda = h.length ^ x[3].length; for (let i = 0; i < h.length; i++) beda |= h.charCodeAt(i) ^ x[3].charCodeAt(i % (x[3].length || 1)); return beda === 0; }

function sesiBaru_(u) {
  const t = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), k = kini_(); hapus_('Sesi', s => s.expires_at < k);
  tambah_('Sesi', { id:cerna_(t), user_id:u.id, expires_at:new Date(Date.now() + LAMA_SESI[u.role] * 864e5).toISOString(), created_at:k }); return t;
}
function penggunaDari_(token) { if (!token) return null; const s = ambil_('Sesi', cerna_(String(token))); if (!s || s.expires_at < kini_()) return null; const u = ambil_('Pengguna', s.user_id); return u && u.active ? u : null; }
function batasi_(kunci, maks, detik, pesan) { const c = tembolok_(), n = Number(c.get('btk|' + kunci) || 0) + 1; c.put('btk|' + kunci, String(n), detik); if (n > maks) throw galat_(429, pesan); }

const siswaTutor_ = id => { const kelas = new Set(semua_('Kelas', k => k.tutor_id === id).map(k => k.id)); return semua_('Siswa', s => (s.tutors || []).includes(id) || kelas.has(s.class_id)).map(s => s.id); };
function bolehLihat_(u, sid) {
  sid = Number(sid); const s = ambil_('Siswa', sid), a = ambil_('Pengguna', sid); if (!s || !a) return false;
  if (u.role === 'admin') return !u.branch_id || a.branch_id === u.branch_id; if (u.role === 'tutor') return siswaTutor_(u.id).includes(sid);
  if (u.role === 'parent') return (s.parents || []).includes(u.id); return u.id === sid;
}
const profil_ = u => ({ id:u.id, role:u.role, name:u.name, username:u.username, phone:u.phone, email:u.email, branch_id:u.branch_id, branch:u.branch_id ? (ambil_('Cabang', u.branch_id) || {}).name || null : null, must_change:!!u.must_change, settings:u.settings || {}, unread:semua_('Notifikasi', n => n.user_id === u.id && !n.read_at).length, org:setelan_().org_name });

/* =====================================================================
 * 4. MATERI & PENILAIAN
 * ===================================================================== */
function tantangan_() { // materi bawaan digabung dengan perubahan admin di sheet Tantangan
  if (_acts) return _acts; const by = new Map(); let qid = 0, pos = 0, hari = 0;
  PROGRAM_TANTANGAN.forEach((a, i) => { if (a[0] !== hari) { hari = a[0]; pos = 0; } const id = i + 1; by.set(id, { id:id, day_id:a[0], pos:++pos, type:a[1], title:a[2], instruction:a[3], active:1, custom:0, q:a[4].map((q, j) => ({ id:++qid, activity_id:id, pos:j + 1, kind:q[0], skill:q[1], item:q[2], scored:q[3], answer:q[4] })) }); });
  semua_('Tantangan').forEach(r => { if (r.custom) by.set(r.id, Object.assign(pilih_(r, 'id day_id pos type title instruction active custom'), { q:(r.questions || []).map((q, j) => ({ id:r.id * 100 + j + 1, activity_id:r.id, pos:j + 1, kind:q.kind, skill:q.skill, item:q.item, scored:1, answer:q.payload.ans, payload:q.payload })) })); else if (by.has(r.id)) Object.assign(by.get(r.id), pilih_(r, 'pos title instruction active')); });
  const list = urut_(Array.from(by.values()), a => a.day_id * 1000 + a.pos), soal = new Map(); list.forEach(a => a.q.forEach(q => soal.set(q.id, q))); return (_acts = { list:list, by:by, soal:soal });
}
// Soal bawaan cukup dikirim nomornya; aplikasi sudah punya isinya. Soal buatan admin dikirim utuh.
const soalKeluar_ = q => q.payload ? Object.assign({ id:q.id, kind:q.kind, skill:q.skill, item:q.item, scored:q.scored }, q.payload) : q.id;
const tantanganHari_ = d => tantangan_().list.filter(a => a.day_id === d && a.active);

const LUAS = { huruf:20, bunyi:18, suku:24, gabung:15, kata:15, kalimat:12, paragraf:5, paham:3 };
const STAT0 = () => ({ runs:0, ms:0, days:[], last:null, n:0, ok:0, firsts:0, first_ok:0, retry:0 });
function belajar_(sid) { const b = ambil_('Belajar', sid) || { id:sid }; ['progress', 'recent', 'breadth', 'weak', 'history', 'badges'].forEach(k => { if (!b[k]) b[k] = {}; }); if (!b.stats) b.stats = STAT0(); return b; }
function simpanBelajar_(b) { let t = JSON.stringify(b.weak); if (t.length > 45000) Object.keys(b.weak).forEach(k => { if (!/0/.test(b.weak[k])) delete b.weak[k]; }); const h = Object.keys(b.history).sort(); while (h.length > 400) delete b.history[h.shift()]; if (ambil_('Belajar', b.id)) ubah_('Belajar', b, {}); else tambah_('Belajar', b); return ambil_('Belajar', b.id); }
const sidik_ = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

function otomatis_(b, skill) {
  const S = setelan_(), q = b.recent[skill] || [], n = q.length; if (n < S.min_answers) return { skill:skill, n:n, score:null, level:null };
  let w = 0, s = 0; q.forEach((x, i) => { const k = 1 - i / (n * 1.6); w += k; s += k * x[3]; }); const score = Math.round(100 * s / w), luas = (b.breadth[skill] || []).length >= LUAS[skill];
  return { skill:skill, n:n, score:score, level:score >= S.level_mahir && n >= 12 && luas ? 3 : score >= S.level_sesuai ? 2 : score >= S.level_mulai ? 1 : 0 };
}
function kemampuan_(sid, b) {
  b = b || belajar_(sid); const tut = {}; semua_('Penilaian', a => a.student_id === sid && a.kind === 'tutor').forEach(a => { if (!tut[a.skill] || tut[a.skill].id < a.id) tut[a.skill] = a; });
  return SKILLS.map(k => { const a = otomatis_(b, k.id), t = tut[k.id], pakai = !!t && t.level !== null, level = pakai ? t.level : a.level; return Object.assign({}, a, { name:k.name, short:k.short, auto:a.level, level:level, label:level === null ? 'Belum ada penilaian' : LEVELS[level], by:pakai ? 'tutor' : 'otomatis', tutorNote:pakai ? t.note : '' }); });
}
function lemah_(b) { return Object.keys(b.weak).map(k => { const i = k.indexOf('|'), v = b.weak[k], ok = v.replace(/0/g, '').length; return { skill:k.slice(0, i), item:k.slice(i + 1), n:v.length, ok:ok }; }).filter(x => x.ok / x.n < 0.6).sort((a, c) => a.ok / a.n - c.ok / c.n || c.n - a.n).slice(0, 12); }
const RUMAH = {
  huruf:['Cari huruf %s pada bungkus makanan atau papan nama di sekitar rumah.', 'Tulis huruf %s di atas tepung atau pasir memakai jari.', 'Nyanyikan lagu ABC sambil menunjuk kartu huruf.'],
  bunyi:['Main tebak bunyi: sebut benda di rumah yang diawali bunyi %s.', 'Ucapkan bunyi huruf bersama anak sambil bercermin dan melihat bentuk mulut.', 'Kumpulkan tiga benda yang bunyi awalnya sama.'],
  suku:['Buat kartu suku kata %s lalu bacakan bergantian.', 'Tepuk tangan satu kali untuk setiap suku kata pada nama anggota keluarga.', 'Lompat ke kertas berisi suku kata yang Anda sebutkan.'],
  gabung:['Susun potongan kertas suku kata menjadi kata %s.', 'Main sambung suku kata: Anda sebut "bo", anak menebak "la".', 'Tempel nama benda di rumah lalu baca bersama.'],
  kata:['Baca label belanjaan dan cari kata seperti %s.', 'Main kotak kata: ambil satu kartu, baca, lalu tunjukkan bendanya.', 'Minta anak membacakan daftar belanja pendek.'],
  kalimat:['Tulis satu kalimat pendek tentang hari ini lalu baca bersama.', 'Baca bergantian: Anda satu kalimat, anak satu kalimat.', 'Minta anak menunjuk setiap kata saat membaca.'],
  paragraf:['Baca satu halaman buku cerita bergambar bersama, sekitar 10 menit.', 'Minta anak membacakan ulang bacaan "%s".', 'Berhenti di setiap titik dan tarik napas bersama.'],
  paham:['Setelah membaca, tanyakan: siapa tokohnya, di mana, dan apa yang terjadi?', 'Minta anak menceritakan ulang dengan kata-katanya sendiri.', 'Gambar bagian cerita yang paling disukai anak.']
};
function saran_(sid, b, skills) {
  const st = ambil_('Siswa', sid), ph = fase_(st.unlocked_day), upto = skills.slice(0, ph.id), low = upto.filter(s => s.level !== null && s.level < 2).sort((a, c) => a.score - c.score)[0], focus = low || upto[upto.length - 1];
  const items = lemah_(b).filter(w => w.skill === focus.skill).map(w => w.item).slice(0, 3), P = b.progress, next = tantanganHari_(st.unlocked_day).slice().sort((x, y) => (P[x.id] ? 1 : 0) - (P[y.id] ? 1 : 0) || (P[x.id] ? P[x.id][2] : 0) - (P[y.id] ? P[y.id][2] : 0) || x.pos - y.pos)[0];
  const ex = items.length ? items.join(', ') : { huruf:'a, i, u', bunyi:'b', suku:'ba, bi, bu', gabung:'bo-la', kata:'bebek', paragraf:'terakhir' }[focus.skill] || '';
  return { focus:focus.skill, focusName:focus.name, reason:low ? focus.name + ' masih ' + focus.label.toLowerCase() + ' (' + (focus.by === 'tutor' ? 'penilaian tutor' : 'skor ' + focus.score) + ').' : 'Melanjutkan ' + ph.land + ': ' + ph.goal.toLowerCase() + '.', items:items, next:next ? { id:next.id, title:next.title, day:next.day_id, type:next.type } : null, needsPractice:!!low, home:RUMAH[focus.skill].map(s => s.replace('%s', ex)), minutes:'10–15 menit' };
}
function latihan_(sid, b, skills) { // soal dari hal yang paling sering keliru, dilengkapi soal fokus
  const st = ambil_('Siswa', sid), r = saran_(sid, b, skills), out = new Map(), pool = []; tantangan_().list.forEach(a => { if (a.active && a.day_id <= st.unlocked_day) a.q.forEach(q => { if (q.scored && (q.kind === 'pilih' || q.kind === 'susun')) pool.push(q); }); });
  lemah_(b).slice(0, 5).forEach(w => acak_(pool.filter(q => q.skill === w.skill && q.item === w.item)).slice(0, 2).forEach(q => out.set(q.id, q)));
  if (out.size < 8) acak_(pool.filter(q => q.skill === r.focus)).slice(0, 8 - out.size).forEach(q => out.set(q.id, q));
  return { id:null, type:'latihan', title:'Latihan Pintar', instruction:'Yuk, latihan yang paling kamu butuhkan!', focus:r.focusName, questions:Array.from(out.values()).slice(0, 8).map(soalKeluar_) };
}
function potret_(sid, b) { const r = {}; let ada = false; kemampuan_(sid, b).forEach(s => { if (s.score !== null) { r[s.skill] = [s.score, s.level]; ada = true; } }); if (ada) b.history[tanggal_()] = r; }
function lencana_(sid, b, badge) {
  if (b.badges[badge]) return null; b.badges[badge] = kini_(); const st = ambil_('Siswa', sid);
  ortuDari_(sid).forEach(p => beritahu_(p.id, st.nickname + ' meraih lencana ' + BADGES[badge].name + '!', BADGES[badge].desc + '.', '/ortu/pencapaian?anak=' + sid)); return badge;
}
function statusHari_(sid, day, b, skills) {
  const S = setelan_(), a = tantanganHari_(day), done = a.filter(x => b.progress[x.id]), sc = done.filter(x => x.q.some(q => q.scored)), acc = sc.length ? Math.round(100 * sc.reduce((t, x) => t + b.progress[x.id][2], 0) / sc.length) : 0;
  const cukup = a.length > 0 && done.length >= Math.ceil(a.length * S.pass_activities / 100); let ok = cukup && (!sc.length || acc >= S.pass_accuracy), why = !cukup ? 'aktivitas' : ok ? '' : 'ketepatan';
  if (ok && day % 4 === 0) { const sk = (skills || kemampuan_(sid, b))[fase_(day).id - 1]; if (sk.level === null || sk.level < 2) { ok = false; why = 'kemampuan'; } }
  return { day:day, total:a.length, done:done.length, acc:acc, ok:ok, why:why };
}
function naik_(sid, b) {
  const ev = [];
  for (let i = 0; i < 40; i++) {
    const st = ambil_('Siswa', sid); if (st.level_locked || st.completed_at) break; const d = st.unlocked_day, s = statusHari_(sid, d, b); if (!s.ok) break; const ph = fase_(d);
    if (d % 4 === 0) { const x = lencana_(sid, b, PHASE_BADGE[ph.id - 1]); if (x) ev.push({ type:'badge', badge:x }); }
    if (d === 32) { ubah_('Siswa', st, { completed_at:kini_() }); ev.push({ type:'tamat' }); ortuDari_(sid).forEach(p => beritahu_(p.id, st.nickname + ' menamatkan Petualangan Membaca 32 Hari!', 'Sertifikat sudah bisa diunduh.', '/ortu/pencapaian?anak=' + sid)); break; }
    ubah_('Siswa', st, { unlocked_day:d + 1 }); ev.push({ type:d % 4 ? 'hari' : 'wilayah', day:d + 1 });
    ortuDari_(sid).forEach(p => beritahu_(p.id, d % 4 ? st.nickname + ' menyelesaikan hari ke-' + d : st.nickname + ' naik ke ' + fase_(d + 1).land + '!', 'Ketepatan jawaban ' + s.acc + '%.', '/ortu/perkembangan?anak=' + sid));
  }
  return ev;
}
const jepit_ = t => { const d = new Date(t); return isNaN(d) || d > new Date() || Date.now() - d > 90 * 864e5 ? kini_() : d.toISOString(); };
function hitungJawaban_(b, runId, q, item, attempt, correct, hinted) {
  const s = b.stats, r = b.recent[q.skill] || (b.recent[q.skill] = []), h = sidik_(runId), nilai = correct ? attempt === 1 ? (hinted ? 0.6 : 1) : attempt === 2 ? 0.4 : 0 : 0, x = r.find(g => g[0] === h && g[1] === q.id && g[2] === item);
  if (x) x[3] = Math.max(x[3], nilai); else { r.unshift([h, q.id, item, nilai]); if (r.length > 30) r.length = 30; }
  s.n++; if (correct) s.ok++; if (attempt > 1 && correct) s.retry++;
  if (attempt === 1) { s.firsts++; if (correct) { s.first_ok++; const l = b.breadth[q.skill] || (b.breadth[q.skill] = []); if (l.length < 40 && !l.includes(item)) l.push(item); } if (item) { const k = q.skill + '|' + item; b.weak[k] = ((correct ? '1' : '0') + (b.weak[k] || '')).slice(0, 6); } }
}
const catatHari_ = (b, t) => { const s = b.stats, d = t.slice(0, 10); s.runs++; if (!s.days.includes(d)) s.days.push(d); if (!s.last || t > s.last) s.last = t; };
/* Menyimpan jawaban (tidak dobel) dan, bila selesai, menghitung bintang serta kemajuan. */
function rekam_(sid, r, o) {
  const st = ambil_('Siswa', sid), finish = o.finish !== false; if (!st) throw galat_(404, 'Siswa tidak ditemukan.'); if (!st.consent_at) throw galat_(403, 'Menunggu persetujuan orang tua.', 'persetujuan');
  if (!r || typeof r.id !== 'string' || !/^[\w-]{5,90}$/.test(r.id) || !Array.isArray(r.answers) || r.answers.length > 400) throw galat_(422, 'Data hasil belajar tidak sah.');
  const M = tantangan_(), act = r.activity_id ? M.by.get(Number(r.activity_id)) : null; if (r.activity_id && !act) throw galat_(404, 'Aktivitas tidak ditemukan.'); if (act && o.via === 'mandiri' && act.day_id > st.unlocked_day) throw galat_(403, 'Petualangan ini belum terbuka.');
  const A = akt_(), old = A.ambil(r.id); if (old && old.student_id !== sid) throw galat_(403, 'Data hasil belajar tidak sah.'); if (old && old.finished_at) return { id:r.id, stars:old.stars, repeat:true, events:[] };
  // Periksa semuanya dulu, baru mencatat, supaya hasil yang ditolak tidak meninggalkan jejak.
  const lama = old ? old.answers || [] : [], cid = new Set(lama.map(x => x[0])), baru = [];
  r.answers.forEach(a => {
    const q = a && M.soal.get(Number(a.q)); if (!q || (act && q.activity_id !== act.id)) throw galat_(422, 'Soal tidak cocok dengan aktivitas.'); if (!q.scored) return; const c = String(a.cid).slice(0, 80); if (cid.has(c)) return; cid.add(c);
    const benar = q.kind === 'pilih' || q.kind === 'susun' ? String(a.given) === q.answer : !!a.correct; // dinilai ulang di server
    baru.push([c, q.id, String(a.item === undefined || a.item === null ? q.item || '' : a.item).slice(0, 120), Math.min(9, Math.max(1, a.attempt | 0)), String(a.given === undefined || a.given === null ? '' : a.given).slice(0, 300), benar ? 1 : 0, a.hinted ? 1 : 0, Math.min(6e5, Math.max(0, a.ms | 0)), jepit_(a.at)]);
  });
  const semua = lama.concat(baru), g = new Map(); semua.forEach(x => { const k = x[1] + '|' + x[2], v = g.get(k) || { q:x[1], f:0, ms:0 }; if (x[3] === 1 && x[5]) v.f = 1; v.ms += x[7]; g.set(k, v); });
  if (finish) { const perlu = act ? act.q.filter(q => q.scored).length : 1, dijawab = new Set(Array.from(g.values()).map(x => x.q)).size; if (perlu && !dijawab) throw galat_(422, 'Aktivitas belum dikerjakan.'); if (act && o.via === 'mandiri' && dijawab < perlu) throw galat_(422, 'Aktivitas belum selesai.'); }
  const b = belajar_(sid), run = old || A.tambah({ id:r.id, student_id:sid, activity_id:act ? act.id : null, day:act ? act.day_id : null, via:o.via, meeting_id:o.meeting || null, started_at:jepit_(r.started_at), finished_at:null, total:0, first_try:0, stars:0, ms:0, answers:[] });
  baru.forEach(x => hitungJawaban_(b, r.id, M.soal.get(x[1]), x[2], x[3], x[5], x[6])); run.answers = semua; A.ubah(run);
  if (!finish) { potret_(sid, b); simpanBelajar_(b); return { id:r.id, run:run }; }
  const v = Array.from(g.values()), total = v.length, first = v.reduce((t, x) => t + x.f, 0), acc = total ? first / total : 1, stars = acc >= 0.85 ? 3 : acc >= 0.6 ? 2 : 1, S = setelan_();
  Object.assign(run, { finished_at:jepit_(r.finished_at), total:total, first_try:first, stars:stars, ms:v.reduce((t, x) => t + x.ms, 0) }); catatHari_(b, run.finished_at); b.stats.ms += run.ms;
  let coins = 2; if (act) { const p = b.progress[act.id] || [0, 0, 0]; coins += Math.max(0, stars - p[1]) * S.coins_per_star; b.progress[act.id] = [p[0] + 1, Math.max(p[1], stars), Math.round(1000 * Math.max(p[2], acc)) / 1000]; }
  ubah_('Siswa', st, { coins:st.coins + coins }); potret_(sid, b); const ev = [], beri = x => { if (lencana_(sid, b, x)) ev.push({ type:'badge', badge:x }); };
  beri('langkah_pertama'); if (b.stats.retry >= 10) beri('pantang_menyerah'); if (b.stats.days.length >= 5) beri('rajin_belajar'); const lanjut = naik_(sid, b); simpanBelajar_(b);
  return { id:r.id, stars:stars, coins:coins, total:total, first:first, events:ev.concat(lanjut) };
}
const tutorDari_ = s => { const k = s.class_id ? ambil_('Kelas', s.class_id) : null; return Array.from(new Set((s.tutors || []).concat(k && k.tutor_id ? [k.tutor_id] : []))).map(t => ambil_('Pengguna', t)).filter(Boolean); };
function ringkasan_(sid) {
  const s = ambil_('Siswa', sid), u = ambil_('Pengguna', sid), k = s.class_id ? ambil_('Kelas', s.class_id) : null, b = belajar_(sid), sk = kemampuan_(sid, b), H = hariProgram_();
  const days = H.map(d => { const a = tantanganHari_(d.day), p = a.filter(x => b.progress[x.id]); return { day:d.day, title:d.title, phase:d.phase, total:a.length, done:p.length, stars:p.reduce((t, x) => t + b.progress[x.id][1], 0) }; }), done = days.reduce((t, d) => t + d.done, 0), total = days.reduce((t, d) => t + d.total, 0), z = b.stats, hist = [];
  Object.keys(b.history).sort().forEach(d => SKILLS.forEach(x => { const v = b.history[d][x.id]; if (v) hist.push({ date:d, skill:x.id, score:v[0], level:v[1] }); }));
  return { student:Object.assign(pilih_(s, 'id nickname birth_date avatar photo_id class_id start_day unlocked_day level_locked coins consent_at consent_photo completed_at'), { name:u.name, username:u.username, active:u.active, branch:u.branch_id ? (ambil_('Cabang', u.branch_id) || {}).name : null, class_name:k ? k.name : null, phase:fase_(s.unlocked_day) }),
    abjad:z.abjad || '', skills:sk, days:days, done:done, total:total, percent:Math.round(100 * done / total), stars:days.reduce((t, d) => t + d.stars, 0), activity:{ runs:z.runs, ms:z.ms, days:z.days.length, last:z.last }, answers:{ n:z.n, ok:z.ok, firsts:z.firsts, first_ok:z.first_ok }, today:statusHari_(sid, s.unlocked_day, b, sk),
    badges:urut_(Object.keys(b.badges).map(x => ({ badge:x, created_at:b.badges[x] })), x => x.created_at), history:hist, recommend:saran_(sid, b, sk), initial:semua_('Penilaian', a => a.student_id === sid && a.kind === 'awal').slice(-8).reverse().map(a => pilih_(a, 'skill level score created_at')),
    tutors:tutorDari_(s).map(t => pilih_(t, 'id name')), parents:ortuDari_(sid).map(p => pilih_(p, 'id name')) };
}
const hariProgram_ = () => PROGRAM_HARI.map(d => { const o = ambil_('Hari', d[0]); return { day:d[0], phase:d[1], title:o ? o.title : d[2], focus:o ? o.focus : d[3] }; });
const judulRun_ = r => { const a = r.activity_id ? tantangan_().by.get(r.activity_id) : null; return a ? a.title : 'Latihan Pintar'; };

/* =====================================================================
 * 5. BERKAS (Google Drive, tidak pernah dibagikan ke publik)
 * ===================================================================== */
function folder_(nama, prop) { const p = properti_(), id = p.getProperty(prop); if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* folder dihapus: buat lagi */ } } const f = DriveApp.createFolder(nama); p.setProperty(prop, f.getId()); return f; }
const folderMedia_ = () => folder_('Wahana Smart Reading - Media (privat)', 'FOLDER_MEDIA'), folderCadangan_ = () => folder_('Wahana Smart Reading - Cadangan (privat)', 'FOLDER_CADANGAN');
function jenis_(b) {
  const t = String.fromCharCode.apply(null, b.slice(0, 12).map(x => x & 255)), z = b.map ? b.slice(0, 2).map(x => x & 255) : [];
  if (t.indexOf('\xff\xd8\xff') === 0) return ['image/jpeg', 'jpg']; if (t.indexOf('\x89PNG') === 0) return ['image/png', 'png']; if (t.indexOf('RIFF') === 0 && t.slice(8) === 'WEBP') return ['image/webp', 'webp'];
  if (t.indexOf('ID3') === 0 || (z[0] === 0xff && (z[1] & 0xe0) === 0xe0)) return ['audio/mpeg', 'mp3']; if (t.indexOf('RIFF') === 0 && t.slice(8) === 'WAVE') return ['audio/wav', 'wav'];
  if (t.slice(4, 8) === 'ftyp') return ['audio/mp4', 'm4a']; if (t.indexOf('\x1aE\xdf\xa3') === 0) return ['audio/webm', 'webm']; if (t.indexOf('OggS') === 0) return ['audio/ogg', 'ogg']; return null;
}
function simpanBerkas_(b, jenis) {
  const f = b && b._file; if (!f || typeof f.b64 !== 'string' || !f.b64) throw galat_(422, 'Pilih berkas dahulu.'); if (f.b64.length * 0.75 > BATAS_BERKAS) throw galat_(413, 'Ukuran berkas maksimal 8 MB.');
  let by; try { by = Utilities.base64Decode(f.b64); } catch (e) { throw galat_(422, 'Berkas rusak.'); } const t = jenis_(by); if (!t || t[0].indexOf(jenis) !== 0) throw galat_(422, jenis === 'image' ? 'Berkas harus berupa foto JPG, PNG, atau WebP.' : 'Berkas harus berupa audio MP3, WAV, M4A, atau rekaman.');
  return { file:folderMedia_().createFile(Utilities.newBlob(by, t[0], Utilities.getUuid() + '.' + t[1])).getId(), mime:t[0] };
}
function bacaBerkas_(id) { let bl; try { bl = DriveApp.getFileById(id).getBlob(); } catch (e) { throw galat_(404, 'Berkas tidak ditemukan.'); } return { mime:bl.getContentType(), b64:Utilities.base64Encode(bl.getBytes()) }; }
const buangBerkas_ = id => _sesudah.push(() => { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* sudah tidak ada */ } });

/* =====================================================================
 * 6. MENGAJAR BERSAMA: keadaan layar disimpan di tembolok agar cepat dibaca berulang
 * ===================================================================== */
const liveBaru_ = m => ({ id:m.id, tutor:m.tutor_id, siswa:Object.keys(m.attendance || {}).map(Number), state:m.state || {}, seq:Date.now(), ev:[], ended:!!m.ended_at });
function live_(id) { const t = tembolok_().get('live|' + id); if (t) return JSON.parse(t); const m = ambil_('Pertemuan', id); return m ? liveBaru_(m) : null; }
function siarkan_(m, jenis, data) { const L = live_(m.id) || liveBaru_(m); L.state = m.state || {}; L.ended = !!m.ended_at; L.seq++; if (jenis !== 'state') { L.ev.push([L.seq, jenis, data]); L.ev = L.ev.slice(-60); } _sesudah.push(() => tembolok_().put('live|' + m.id, JSON.stringify(L), 21600)); }
function pertemuan_(u, id) { const m = ambil_('Pertemuan', id); if (!m || !(u.role === 'tutor' ? m.tutor_id === u.id : u.role === 'student' && String(u.id) in (m.attendance || {}))) throw galat_(404, 'Pertemuan tidak ditemukan.'); return m; }
const liveUntuk_ = sid => { const m = semua_('Pertemuan', x => !x.ended_at && String(sid) in (x.attendance || {})).pop(); return m ? { id:m.id, tutor:nama_(m.tutor_id) } : null; };

/* =====================================================================
 * 7. ALAMAT API
 * rute(metode, pola, peran, fungsi, opsi). Peran: null = tanpa masuk, '' = semua yang sudah masuk.
 * ===================================================================== */
const RUTE = [];
function rute_(m, pola, peran, f, o) { const nama = []; RUTE.push({ m:m, re:new RegExp('^' + pola.replace(/:(\w+)/g, (_, k) => { nama.push(k); return '([^/]+)'; }) + '$'), nama:nama, peran:peran, f:f, o:o || {} }); }
const PW = { req:1, min:8, max:200, label:'Kata sandi' }, EMAIL = ['text', { max:120, re:/^\S+@\S+\.\S+$/, msg:'Email tidak sah.' }];
const USERNAME = { req:1, min:3, max:40, label:'Nama pengguna', re:/^[a-zA-Z0-9._@-]+$/, msg:'Nama pengguna hanya boleh huruf, angka, titik, garis bawah, atau strip.' };
const adaAdmin_ = () => !!cari_('Pengguna', u => u.role === 'admin'), masuk_ = u => { const token = sesiBaru_(u); return Object.assign(profil_(u), { token:token }); };
const cariNama_ = n => { n = String(n || '').trim().toLowerCase(); return cari_('Pengguna', u => u.username.toLowerCase() === n); };
const akunBaru_ = o => tambah_('Pengguna', Object.assign({ active:1, must_change:0, settings:{}, failed:0, created_at:kini_() }, o));

rute_('GET', '/setup', null, () => ({ needed:!adaAdmin_() }));
rute_('POST', '/setup', null, c => {
  if (adaAdmin_()) throw galat_(409, 'Aplikasi sudah disiapkan.'); batasi_('setup', 20, 3600, 'Terlalu banyak percobaan. Coba lagi satu jam lagi.'); const kode = properti_().getProperty('KODE_PENYIAPAN');
  if (!kode || String(c.b.code).trim() !== kode) throw galat_(403, 'Kode penyiapan salah. Lihat kode pada log fungsi siapkan().');
  const v = sah_(c.b, { name:['text', { req:1, label:'Nama' }], username:['text', USERNAME], password:['text', PW], branch:['text', { req:1, label:'Nama cabang' }] }), h = sandiBaru_(v.password);
  if (!semua_('Cabang').length) tambah_('Cabang', { name:v.branch, active:1 }); const u = akunBaru_({ role:'admin', name:v.name, username:v.username, password_hash:h }); _sesudah.push(() => properti_().deleteProperty('KODE_PENYIAPAN')); return masuk_(u);
});
rute_('POST', '/login', null, c => {
  const nama = String(c.b.username || '').trim().slice(0, 60), salah = galat_(401, 'Nama pengguna atau kata sandi salah.'); batasi_('masuk|' + cerna_(nama.toLowerCase()), 30, 600, 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
  let u = cariNama_(nama); if (u && u.locked_until && u.locked_until > kini_()) throw galat_(429, 'Akun dikunci sementara karena terlalu sering salah. Coba lagi 10 menit lagi.');
  const hash = u ? u.password_hash : null, ok = sandiCocok_(String(c.b.password || '').slice(0, 200), hash); if (!u) throw salah; // dihitung sebelum mengunci agar pengguna lain tidak menunggu
  kunci_(); u = ambil_('Pengguna', u.id); if (!u || u.password_hash !== hash) throw salah;
  if (!ok) { const f = u.failed + 1; ubah_('Pengguna', u, { failed:f >= 6 ? 0 : f, locked_until:f >= 6 ? new Date(Date.now() + 6e5).toISOString() : null }); return { _galat:salah }; }
  if (!u.active) throw galat_(403, 'Akun ini dinonaktifkan. Hubungi admin Wahana Edukasi.'); ubah_('Pengguna', u, { failed:0, locked_until:null, last_login:kini_() }); if (c.token) hapus_('Sesi', s => s.id === cerna_(c.token)); return masuk_(u);
}, { lepas:1 });
rute_('POST', '/logout', null, c => { if (c.token) hapus_('Sesi', s => s.id === cerna_(c.token)); return { ok:1 }; });
rute_('GET', '/me', '', c => profil_(c.u), { sandi:1 });
rute_('PUT', '/me/password', '', c => {
  const v = sah_(c.b, { password:['text', Object.assign({}, PW, { label:'Kata sandi baru' })] }), lama = String(c.b.old || '').slice(0, 200); batasi_('ganti|' + c.u.id, 20, 600, 'Terlalu banyak percobaan. Coba lagi 10 menit lagi.');
  if (!sandiCocok_(lama, c.u.password_hash)) throw galat_(422, 'Kata sandi lama salah.'); if (v.password === lama) throw galat_(422, 'Kata sandi baru harus berbeda.');
  ubah_('Pengguna', c.u, { password_hash:sandiBaru_(v.password), must_change:0 }); const ini = cerna_(c.token); hapus_('Sesi', s => s.user_id === c.u.id && s.id !== ini); return { ok:1 };
}, { sandi:1 });
rute_('PUT', '/me/profile', '', c => { if (c.u.role === 'student') throw galat_(403, 'Minta bantuan orang tua, ya.'); const v = sah_(c.b, { name:['text', { req:1, label:'Nama' }], phone:['text', { max:30 }], email:EMAIL }); ubah_('Pengguna', c.u, { name:v.name, phone:v.phone || '', email:v.email || '' }); return { ok:1 }; });
const suara_ = b => { const vol = Number(b.volume === undefined || b.volume === null ? 1 : b.volume); return { voice:b.voice === 'bimo' ? 'bimo' : 'lala', volume:Math.min(1, Math.max(0, vol)) || 0, speed:Math.min(1.25, Math.max(0.6, Number(b.speed) || 1)), sfx:b.sfx !== false }; };
rute_('PUT', '/me/settings', '', c => { const s = suara_(c.b); ubah_('Pengguna', c.u, { settings:s }); return s; });
rute_('GET', '/notifications', '', c => semua_('Notifikasi', n => n.user_id === c.u.id).slice(-60).reverse().map(bersih_));
rute_('POST', '/notifications/read', '', c => { const k = kini_(); semua_('Notifikasi', n => n.user_id === c.u.id && !n.read_at).forEach(n => ubah_('Notifikasi', n, { read_at:k })); return { ok:1 }; });
rute_('GET', '/content', '', () => ({ ringkas:1, days:hariProgram_().map(d => Object.assign(d, { activities:tantanganHari_(d.day).map(a => ({ id:a.id, day:d.day, type:a.type, title:a.title, instruction:a.instruction, questions:a.custom ? a.q.map(soalKeluar_) : 0 })) })),
  audio:semua_('Audio', a => a.file).reduce((o, a) => { o[a.voice + '|' + a.key] = a.file; return o; }, {}), images:semua_('Gambar', a => a.file).reduce((o, a) => { o[a.id] = a.file; return o; }, {}) }));

/* ---- siswa: dipakai bersama admin, tutor, orang tua (opsi milik = harus berhak atas siswa itu) ---- */
const MILIK = { milik:1 }, bukanSiswa_ = c => { if (c.u.role === 'student') throw galat_(403, 'Khusus orang tua dan tutor.'); };
rute_('GET', '/students/:sid/summary', '', c => ringkasan_(c.sid), MILIK);
rute_('GET', '/students/:sid/runs', '', c => turun_(akt_().ringkas().filter(r => r.student_id === c.sid && r.finished_at), r => r.finished_at).slice(0, 200).map(r => { const a = tantangan_().by.get(r.activity_id); return Object.assign(pilih_(r, 'id day via finished_at total first_try stars ms'), { title:judulRun_(r), type:a ? a.type : null }); }), MILIK);
rute_('GET', '/students/:sid/runs/:id', '', c => { const r = akt_().ambil(c.p.id); if (!r || r.student_id !== c.sid) return []; return (r.answers || []).map((x, i) => { const q = tantangan_().soal.get(x[1]) || {}; return { id:i + 1, soal:q.payload ? soalKeluar_(q) : x[1], item:x[2], skill:q.skill, kind:q.kind, answer:q.answer, attempt:x[3], given:x[4], correct:x[5], hinted:x[6], ms:x[7], created_at:x[8] }; }); }, MILIK);
rute_('GET', '/students/:sid/notes', '', c => { bukanSiswa_(c); return semua_('Catatan', n => n.student_id === c.sid && (c.u.role !== 'parent' || n.shared)).reverse().map(n => Object.assign(bersih_(n), { tutor:nama_(n.tutor_id) })); }, MILIK);
rute_('GET', '/students/:sid/media', '', c => { bukanSiswa_(c); return semua_('Berkas', m => m.student_id === c.sid && m.kind === 'dokumentasi' && (c.u.role !== 'parent' || m.shared)).reverse().map(m => Object.assign(pilih_(m, 'id caption shared created_at'), { uploader:nama_(m.uploader_id) })); }, MILIK);
const kelasNama_ = id => { const k = id ? ambil_('Kelas', id) : null; return k ? k.name : null; }, panggilan_ = id => { const s = id ? ambil_('Siswa', id) : null; return s ? s.nickname : null; };
const urutJadwal_ = a => a.sort((x, y) => y.date.localeCompare(x.date) || x.start_time.localeCompare(y.start_time));
rute_('GET', '/students/:sid/schedules', '', c => { const s = ambil_('Siswa', c.sid); return urutJadwal_(semua_('Jadwal', j => j.student_id === c.sid || (s.class_id && j.class_id === s.class_id))).slice(0, 100).map(j => { const m = semua_('Pertemuan', x => x.schedule_id === j.id && String(c.sid) in (x.attendance || {})).pop(); return Object.assign(bersih_(j), { tutor:nama_(j.tutor_id), class_name:kelasNama_(j.class_id), attendance:m ? m.attendance[c.sid] : null }); }); }, MILIK);
rute_('GET', '/students/:sid/report', '', c => { bukanSiswa_(c); const h = {}; semua_('Pertemuan', m => m.ended_at && String(c.sid) in (m.attendance || {})).forEach(m => { const x = m.attendance[c.sid]; h[x] = (h[x] || 0) + 1; }); return { org:setelan_().org_name, summary:ringkasan_(c.sid), notes:semua_('Catatan', n => n.student_id === c.sid && (c.u.role !== 'parent' || n.shared)).slice(-6).reverse().map(n => Object.assign(bersih_(n), { tutor:nama_(n.tutor_id) })), attendance:h }; }, MILIK);
rute_('GET', '/students/:sid/certificate', '', c => { const f = Number(c.q.fase) || 0, s = ambil_('Siswa', c.sid), t = f ? belajar_(c.sid).badges[PHASE_BADGE[f - 1]] : s.completed_at; if (!t) throw galat_(409, 'Sertifikat tersedia setelah tahap ini selesai.'); return { org:setelan_().org_name, name:nama_(c.sid), at:t, fase:f }; }, MILIK);
rute_('PUT', '/students/:sid/audio', '', c => { const s = suara_(c.b); ubah_('Pengguna', ambil_('Pengguna', c.sid), { settings:s }); return s; }, MILIK);
rute_('GET', '/students/:sid/audio', '', c => Object.assign(suara_({}), ambil_('Pengguna', c.sid).settings || {}), MILIK);
rute_('GET', '/media/:id', '', c => { const m = ambil_('Berkas', c.p.id), u = c.u; if (!m || !bolehLihat_(u, m.student_id) || (m.kind === 'dokumentasi' && (u.role === 'student' || (u.role === 'parent' && !m.shared)))) throw galat_(404, 'Berkas tidak ditemukan.'); return bacaBerkas_(m.file); });
rute_('GET', '/asset/:file', '', c => { if (!cari_('Audio', a => a.file === c.p.file) && !cari_('Gambar', a => a.file === c.p.file)) throw galat_(404, 'Berkas tidak ditemukan.'); return bacaBerkas_(c.p.file); });
rute_('POST', '/students/:sid/photo', '', c => { if (!['admin', 'parent'].includes(c.u.role)) throw galat_(403, 'Tidak diizinkan.'); const s = ambil_('Siswa', c.sid); if (!s.consent_photo) throw galat_(403, 'Persetujuan foto dari orang tua belum diberikan.'); const m = tambah_('Berkas', Object.assign({ student_id:c.sid, uploader_id:c.u.id, kind:'foto', shared:1, created_at:kini_() }, simpanBerkas_(c.b, 'image'))); semua_('Berkas', x => x.kind === 'foto' && x.student_id === c.sid && x.id !== m.id).forEach(x => buangBerkas_(x.file)); hapus_('Berkas', x => x.kind === 'foto' && x.student_id === c.sid && x.id !== m.id); ubah_('Siswa', s, { photo_id:m.id }); return { id:m.id }; }, MILIK);

/* ---- pesan orang tua <-> tutor (siswa tidak punya akses) ---- */
function obrolan_(c) { const u = c.u, lain = Number(c.p.other); if (!['parent', 'tutor'].includes(u.role)) throw galat_(403, 'Pesan hanya untuk orang tua dan tutor.'); const p = u.role === 'parent' ? u.id : lain, t = u.role === 'parent' ? lain : u.id; if (!(ambil_('Siswa', c.sid).parents || []).includes(p) || !siswaTutor_(t).includes(c.sid)) throw galat_(404, 'Percakapan tidak ditemukan.'); return { student_id:c.sid, parent_id:p, tutor_id:t }; }
const isiObrolan_ = t => semua_('Pesan', m => m.student_id === t.student_id && m.parent_id === t.parent_id && m.tutor_id === t.tutor_id);
rute_('GET', '/messages/:sid/:other', '', c => { const t = obrolan_(c), belum = () => isiObrolan_(t).filter(m => m.sender_id !== c.u.id && !m.read_at); if (belum().length) { kunci_(); const k = kini_(); belum().forEach(m => ubah_('Pesan', m, { read_at:k })); } return isiObrolan_(t).slice(-200).map(m => pilih_(m, 'id sender_id body created_at read_at')); }, MILIK);
rute_('POST', '/messages/:sid/:other', '', c => { const t = obrolan_(c), v = sah_(c.b, { body:['text', { req:1, max:2000, label:'Pesan' }] }); tambah_('Pesan', Object.assign({ sender_id:c.u.id, body:v.body, created_at:kini_() }, t)); beritahu_(Number(c.p.other), 'Pesan baru dari ' + c.u.name, v.body.slice(0, 90), (c.u.role === 'parent' ? '/tutor/pesan' : '/ortu/pesan') + '?anak=' + t.student_id); return { ok:1 }; }, MILIK);
const utas_ = (sid, lain, aku) => { const s = ambil_('Siswa', sid), p = lain.role === 'parent' ? lain.id : aku.id, t = lain.role === 'parent' ? aku.id : lain.id, m = isiObrolan_({ student_id:sid, parent_id:p, tutor_id:t }); return { student_id:sid, nickname:s.nickname, avatar:s.avatar, other:lain.id, name:lain.name, last:m.length ? m[m.length - 1].body : null, unread:m.filter(x => x.sender_id === lain.id && !x.read_at).length }; };

/* ---- siswa ---- */
rute_('GET', '/student/state', 'student', c => { const id = c.u.id, s = ringkasan_(id), b = belajar_(id), p = {}; delete s.history; delete s.parents; Object.keys(b.progress).forEach(k => { p[k] = b.progress[k][1]; }); return Object.assign(s, { collection:ambil_('Siswa', id).collection || [], progress:p, practice:latihan_(id, b, s.skills), live:liveUntuk_(id) }); });
// Huruf yang sudah dikenal di Negeri Abjad. Hanya bertambah, tidak pernah berkurang.
rute_('POST', '/student/abjad', 'student', c => { const id = c.u.id, b = belajar_(id), semua = (b.stats.abjad || '') + String(c.b.huruf || '').slice(0, 60); if (!ambil_('Siswa', id).consent_at) throw galat_(403, 'Menunggu persetujuan orang tua.', 'persetujuan'); b.stats.abjad = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(l => semua.indexOf(l) >= 0).join(''); simpanBelajar_(b); return { abjad:b.stats.abjad }; });
rute_('POST', '/student/runs', 'student', c => ({ results:[].concat(c.b.runs || []).slice(0, 100).map(x => { try { return rekam_(c.u.id, x, { via:'mandiri' }); } catch (e) { if (!e.status) throw e; return { id:x ? x.id : null, error:e.message, code:e.kode }; } }) }));
rute_('POST', '/student/buy', 'student', c => { const k = String(c.b.item), harga = Object.prototype.hasOwnProperty.call(COLLECTION, k) && COLLECTION[k], s = ambil_('Siswa', c.u.id), punya = s.collection || []; if (!harga) throw galat_(404, 'Karakter tidak ada.'); if (punya.includes(k)) throw galat_(409, 'Sudah kamu miliki.'); if (s.coins < harga) throw galat_(422, 'Koinmu belum cukup. Ayo belajar lagi!'); ubah_('Siswa', s, { coins:s.coins - harga, collection:punya.concat([k]) }); return { ok:1 }; });
rute_('POST', '/student/avatar', 'student', c => { const k = String(c.b.avatar), s = ambil_('Siswa', c.u.id); if (!FREE_AVATARS.concat(s.collection || []).includes(k)) throw galat_(403, 'Karakter belum dimiliki.'); ubah_('Siswa', s, { avatar:k }); return { ok:1 }; });

/* ---- mengajar bersama ---- */
rute_('GET', '/live/:id/poll', 'tutor,student', c => { const L = live_(c.p.id); if (!L || !(c.u.role === 'tutor' ? L.tutor === c.u.id : L.siswa.includes(c.u.id))) throw galat_(404, 'Pertemuan tidak ditemukan.'); const sejak = Number(c.q.sejak) || 0; return { seq:L.seq, state:L.state, ended:L.ended, ev:sejak ? L.ev.filter(e => e[0] > sejak && (c.u.role === 'tutor' || e[1] !== 'answer')) : [] }; });
rute_('GET', '/live/:id', 'tutor,student', c => { const m = pertemuan_(c.u, c.p.id); return { id:m.id, started_at:m.started_at, ended_at:m.ended_at, state:m.state || {}, students:Object.keys(m.attendance).map(Number).filter(s => c.u.role === 'tutor' || s === c.u.id).map(s => Object.assign(pilih_(ambil_('Siswa', s) || {}, 'id nickname avatar unlocked_day level_locked'), { status:m.attendance[s] })).filter(s => s.id) }; });
rute_('PUT', '/live/:id/state', 'tutor', c => { const m = pertemuan_(c.u, c.p.id), b = c.b; if (m.ended_at) throw galat_(409, 'Pertemuan sudah selesai.'); const s = { activity:Number(b.activity) || null, q:Math.max(0, b.q | 0), round:Math.max(0, b.round | 0), play:b.play | 0, instr:b.instr | 0, hint:!!b.hint, reveal:!!b.reveal, turn:Number(b.turn) || null }; ubah_('Pertemuan', m, { state:s }); siarkan_(m, 'state'); return s; });
rute_('POST', '/live/:id/answer', 'tutor,student', c => {
  const m = pertemuan_(c.u, c.p.id), sid = c.u.role === 'student' ? c.u.id : Number(c.b.student_id), st = m.state || {}, j = c.b.answers; if (m.ended_at) throw galat_(409, 'Pertemuan sudah selesai.'); if (!(String(sid) in m.attendance)) throw galat_(404, 'Siswa tidak ada di pertemuan ini.'); if (!st.activity) throw galat_(409, 'Belum ada tantangan.');
  rekam_(sid, { id:'m' + m.id + '-' + st.activity + '-' + st.round + '-' + sid, activity_id:st.activity, started_at:kini_(), answers:j }, { via:'tutor', meeting:m.id, finish:false }); siarkan_(m, 'answer', { student_id:sid, answers:j.map(a => ({ q:a.q, correct:!!a.correct, given:String(a.given || '').slice(0, 80), attempt:a.attempt })) }); return { ok:1 };
});
rute_('POST', '/live/:id/finish-activity', 'tutor', c => { const m = pertemuan_(c.u, c.p.id), st = m.state || {}, out = []; Object.keys(m.attendance).forEach(s => { const r = akt_().ambil('m' + m.id + '-' + st.activity + '-' + st.round + '-' + s); if (r && !r.finished_at && r.answers && r.answers.length) out.push(Object.assign({ student_id:Number(s) }, rekam_(Number(s), { id:r.id, activity_id:r.activity_id, finished_at:kini_(), answers:[] }, { via:'tutor', meeting:m.id }))); }); siarkan_(m, 'done', out.map(o => pilih_(o, 'student_id stars'))); return out; });

/* ---- tutor ---- */
const jadwalKeluar_ = j => { const m = semua_('Pertemuan', x => x.schedule_id === j.id).pop(); return Object.assign(bersih_(j), { class_name:kelasNama_(j.class_id), student_name:panggilan_(j.student_id), meeting_id:m ? m.id : null }); };
const terbaru_ = (ids, n) => turun_(akt_().ringkas(1500).filter(r => r.finished_at && ids.has(r.student_id)), r => r.finished_at).slice(0, n);
rute_('GET', '/tutor/dashboard', 'tutor', c => {
  const ids = siswaTutor_(c.u.id), hari = tanggal_(), st = urut_(ids.map(id => ambil_('Siswa', id)).filter(s => (ambil_('Pengguna', s.id) || {}).active), s => s.nickname).map(s => { const b = belajar_(s.id), sk = kemampuan_(s.id, b), r = saran_(s.id, b, sk), n = semua_('Catatan', x => x.student_id === s.id).pop(); return Object.assign(pilih_(s, 'id nickname avatar photo_id unlocked_day level_locked consent_at consent_photo completed_at'), { name:nama_(s.id), class_name:kelasNama_(s.class_id), last_at:b.stats.last, done:Object.keys(b.progress).length, last_note:n ? n.summary : null, land:fase_(s.unlocked_day).land, skills:sk.map(k => ({ id:k.skill, level:k.level, score:k.score })), focus:r.focusName, needs:r.needsPractice, reason:r.reason, day:statusHari_(s.id, s.unlocked_day, b, sk) }); });
  const buka = semua_('Pertemuan', m => m.tutor_id === c.u.id && !m.ended_at).pop(); return { today:hari, schedules:urut_(semua_('Jadwal', j => j.tutor_id === c.u.id && j.date === hari), j => j.start_time).map(jadwalKeluar_), students:st, open:buka ? pilih_(buka, 'id started_at') : null, recent:terbaru_(new Set(ids), 12).map(r => Object.assign(pilih_(r, 'finished_at stars total first_try student_id'), { nickname:panggilan_(r.student_id), title:judulRun_(r) })) };
});
rute_('GET', '/tutor/schedules', 'tutor', c => urutJadwal_(semua_('Jadwal', j => j.tutor_id === c.u.id)).slice(0, 200).map(jadwalKeluar_));
rute_('GET', '/tutor/meetings', 'tutor', c => { const n = {}; akt_().ringkas().forEach(r => { if (r.meeting_id && r.finished_at) n[r.meeting_id] = (n[r.meeting_id] || 0) + 1; }); return semua_('Pertemuan', m => m.tutor_id === c.u.id).reverse().slice(0, 200).map(m => Object.assign(pilih_(m, 'id started_at ended_at'), { students:Object.keys(m.attendance || {}).map(panggilan_).filter(Boolean).join(', '), activities:n[m.id] || 0, reports:semua_('Catatan', x => x.meeting_id === m.id).length })); });
rute_('POST', '/tutor/meetings', 'tutor', c => {
  const v = sah_(c.b, { students:['ids', { req:1, label:'Siswa' }], schedule_id:['int', {}] }); if (!v.students.length) throw galat_(422, 'Pilih minimal satu siswa.'); if (v.students.some(s => !bolehLihat_(c.u, s))) throw galat_(404, 'Siswa tidak ditemukan.');
  const no = v.students.map(s => ambil_('Siswa', s)).filter(s => !s.consent_at); if (no.length) throw galat_(422, 'Persetujuan orang tua belum ada untuk: ' + no.map(s => s.nickname).join(', ') + '.'); if (v.schedule_id && !cari_('Jadwal', j => j.id === v.schedule_id && j.tutor_id === c.u.id)) throw galat_(404, 'Jadwal tidak ditemukan.');
  if (cari_('Pertemuan', m => m.tutor_id === c.u.id && !m.ended_at)) throw galat_(409, 'Masih ada pertemuan yang berjalan. Selesaikan dahulu.'); const h = {}; v.students.forEach(s => { h[s] = 'hadir'; }); return { id:tambah_('Pertemuan', { tutor_id:c.u.id, schedule_id:v.schedule_id || null, started_at:kini_(), state:{}, attendance:h }).id };
});
rute_('GET', '/tutor/meetings/:id', 'tutor', c => { const m = pertemuan_(c.u, c.p.id); return Object.assign(pilih_(m, 'id tutor_id schedule_id started_at ended_at state'), { students:Object.keys(m.attendance).map(s => Object.assign(pilih_(ambil_('Siswa', s) || {}, 'id nickname avatar'), { status:m.attendance[s] })).filter(s => s.id), runs:urut_(akt_().ringkas().filter(r => r.meeting_id === m.id && r.finished_at), r => r.finished_at).map(r => Object.assign(pilih_(r, 'student_id total first_try stars day'), { title:judulRun_(r) })), notes:semua_('Catatan', n => n.meeting_id === m.id).map(bersih_) }); });
const NOTE = { summary:['text', { req:1, min:5, max:2000, label:'Catatan pembelajaran' }], strengths:['text', { max:1000 }], needs:['text', { max:1000 }], home:['text', { max:1500 }], score:['int', { min:0, max:100, label:'Nilai' }], shared:['bool'] };
const kabariCatatan_ = (u, sid) => ortuDari_(sid).forEach(p => beritahu_(p.id, 'Laporan baru tentang ' + panggilan_(sid), 'Dari ' + u.name + '.', '/ortu/laporan?anak=' + sid));
function catatan_(u, sid, b, mid) { const v = sah_(b, NOTE), n = tambah_('Catatan', { student_id:sid, tutor_id:u.id, meeting_id:mid || null, summary:v.summary, strengths:v.strengths || '', needs:v.needs || '', home:v.home || '', score:v.score === undefined ? null : v.score, shared:v.shared || 0, created_at:kini_() }); if (v.shared) kabariCatatan_(u, sid); return n.id; }
rute_('POST', '/tutor/meetings/:id/end', 'tutor', c => {
  const m = pertemuan_(c.u, c.p.id), h = Object.assign({}, m.attendance), a = c.b.attendance || {}; if (m.ended_at) throw galat_(409, 'Pertemuan sudah selesai.'); Object.keys(a).forEach(s => { if (!['hadir', 'izin', 'sakit', 'alpa'].includes(a[s])) throw galat_(422, 'Status kehadiran tidak sah.'); if (s in h) h[s] = a[s]; });
  (c.b.notes || []).forEach(n => { if (!(String(n.student_id) in h)) throw galat_(404, 'Siswa tidak ada di pertemuan ini.'); catatan_(c.u, Number(n.student_id), n, m.id); }); ubah_('Pertemuan', m, { attendance:h, ended_at:kini_() }); const j = m.schedule_id ? ambil_('Jadwal', m.schedule_id) : null; if (j) ubah_('Jadwal', j, { status:'selesai' }); siarkan_(m, 'end', {}); return { ok:1 };
});
rute_('POST', '/tutor/students/:sid/notes', 'tutor', c => ({ id:catatan_(c.u, c.sid, c.b) }), MILIK);
const catatanku_ = c => { const n = ambil_('Catatan', c.p.id); if (!n || n.tutor_id !== c.u.id) throw galat_(404, 'Catatan tidak ditemukan.'); return n; };
rute_('PUT', '/tutor/notes/:id/share', 'tutor', c => { const n = catatanku_(c), s = c.b.shared ? 1 : 0, dulu = n.shared; ubah_('Catatan', n, { shared:s }); if (s && !dulu) kabariCatatan_(c.u, n.student_id); return { ok:1 }; });
rute_('DELETE', '/tutor/notes/:id', 'tutor', c => { const n = catatanku_(c); hapus_('Catatan', x => x === n); return { ok:1 }; });
rute_('POST', '/tutor/students/:sid/assess', 'tutor', c => { const v = sah_(c.b, { skill:['text', { req:1 }], level:['int', { min:0, max:3 }], note:['text', { max:500 }] }), lv = v.level === undefined ? null : v.level; if (!SKILLS.some(s => s.id === v.skill)) throw galat_(422, 'Kemampuan tidak dikenal.'); tambah_('Penilaian', { student_id:c.sid, kind:'tutor', skill:v.skill, level:lv, note:v.note || '', tutor_id:c.u.id, created_at:kini_() }); catat_(c.u, 'menilai', 'siswa', c.sid, v.skill + ': ' + (lv === null ? 'otomatis' : lv)); const b = belajar_(c.sid); potret_(c.sid, b); const ev = naik_(c.sid, b); simpanBelajar_(b); return { events:ev }; }, MILIK);
rute_('PUT', '/tutor/students/:sid/level', 'tutor', c => { const v = sah_(c.b, { unlocked_day:['int', { min:1, max:32, label:'Hari' }], level_locked:['bool'] }), s = ambil_('Siswa', c.sid); if (v.unlocked_day) ubah_('Siswa', s, { unlocked_day:v.unlocked_day }); if (v.level_locked !== undefined && v.level_locked !== null) ubah_('Siswa', s, { level_locked:v.level_locked }); catat_(c.u, 'mengatur level', 'siswa', c.sid, v); return pilih_(s, 'unlocked_day level_locked'); }, MILIK);
// Tes kemampuan awal: tiga sampai empat soal per kemampuan, dari yang termudah.
rute_('GET', '/tutor/placement', 'tutor', () => SKILLS.map((k, i) => { const p = []; tantangan_().list.forEach(a => { if (a.active && a.type !== 'kilat' && a.type !== 'evaluasi' && a.day_id >= i * 4 + 1 && a.day_id <= i * 4 + 4) a.q.forEach(q => { if (q.skill === k.id && q.scored && q.kind === 'pilih') p.push(q); }); }); return { skill:k.id, name:k.name, questions:acak_(p).slice(0, 40).filter((q, n, a) => i > 6 || a.findIndex(x => x.item === q.item) === n).slice(0, 4).map(soalKeluar_) }; }));
rute_('POST', '/tutor/students/:sid/placement', 'tutor', c => {
  const sid = c.sid; if (!Array.isArray(c.b.results) || !c.b.results.length) throw galat_(422, 'Hasil tes kosong.'); const r = rekam_(sid, { id:c.b.id, activity_id:null, started_at:c.b.started_at, answers:c.b.answers || [] }, { via:'tes_awal', finish:false }).run; if (!r) throw galat_(409, 'Tes ini sudah tersimpan.');
  r.finished_at = kini_(); const b = belajar_(sid), by = {}; catatHari_(b, r.finished_at); r.answers.forEach(x => { if (x[3] !== 1) return; const k = tantangan_().soal.get(x[1]).skill, v = by[k] || (by[k] = { skill:k, n:0, ok:0 }); v.n++; v.ok += x[5]; });
  let first = SKILLS.findIndex(k => !by[k.id] || by[k.id].ok / by[k.id].n < 0.7); if (first < 0) first = 7; SKILLS.forEach(k => { if (by[k.id]) { const s = Math.round(100 * by[k.id].ok / by[k.id].n); tambah_('Penilaian', { student_id:sid, kind:'awal', skill:k.id, score:s, level:s >= 70 ? 2 : s >= 50 ? 1 : 0, note:'', tutor_id:c.u.id, created_at:kini_() }); } });
  const day = first * 4 + 1; ubah_('Siswa', ambil_('Siswa', sid), { start_day:day, unlocked_day:day }); potret_(sid, b); simpanBelajar_(b); catat_(c.u, 'tes awal', 'siswa', sid, 'mulai hari ' + day); return { day:day, land:PHASES[first].land, goal:PHASES[first].goal, scores:by };
}, MILIK);
rute_('POST', '/tutor/students/:sid/media', 'tutor', c => { const v = sah_(c.b, { caption:['text', { max:300 }], shared:['bool'] }); if (!ambil_('Siswa', c.sid).consent_photo) throw galat_(403, 'Orang tua belum menyetujui dokumentasi foto untuk anak ini.'); const m = tambah_('Berkas', Object.assign({ student_id:c.sid, uploader_id:c.u.id, kind:'dokumentasi', caption:v.caption || '', shared:v.shared || 0, created_at:kini_() }, simpanBerkas_(c.b, 'image'))); if (v.shared) ortuDari_(c.sid).forEach(p => beritahu_(p.id, 'Foto kegiatan belajar baru', v.caption || '', '/ortu/laporan?anak=' + c.sid)); return { id:m.id }; }, MILIK);
rute_('DELETE', '/tutor/media/:id', 'tutor', c => { const m = ambil_('Berkas', c.p.id); if (!m || m.uploader_id !== c.u.id || m.kind !== 'dokumentasi') throw galat_(404, 'Foto tidak ditemukan.'); buangBerkas_(m.file); hapus_('Berkas', x => x === m); return { ok:1 }; });
rute_('GET', '/tutor/threads', 'tutor', c => { const out = []; siswaTutor_(c.u.id).forEach(s => (ambil_('Siswa', s).parents || []).forEach(p => { const o = ambil_('Pengguna', p); if (o) out.push(utas_(s, o, c.u)); })); return out.sort((a, b) => b.unread - a.unread || a.nickname.localeCompare(b.nickname)); });

/* ---- orang tua ---- */
rute_('GET', '/parent/children', 'parent', c => urut_(semua_('Siswa', s => (s.parents || []).includes(c.u.id) && (ambil_('Pengguna', s.id) || {}).active), s => s.nickname).map(s => Object.assign(pilih_(s, 'id nickname avatar photo_id unlocked_day consent_at consent_photo'), { name:nama_(s.id) })));
rute_('POST', '/parent/children/:sid/consent', 'parent', c => { const v = sah_(c.b, { data:['bool'], photo:['bool'] }); ubah_('Siswa', ambil_('Siswa', c.sid), { consent_at:v.data ? kini_() : null, consent_by:v.data ? c.u.name : null, consent_photo:v.data && v.photo ? 1 : 0 }); catat_(c.u, 'persetujuan data', 'siswa', c.sid, 'data: ' + (v.data ? 'ya' : 'tidak') + ', foto: ' + (v.photo ? 'ya' : 'tidak')); return { ok:1 }; }, MILIK);
// Mode anak: sesi orang tua ditutup sehingga anak tidak bisa kembali ke data orang tua.
rute_('POST', '/parent/children/:sid/play', 'parent', c => { const a = ambil_('Pengguna', c.sid); if (!a.active) throw galat_(404, 'Siswa tidak ditemukan.'); if (!ambil_('Siswa', c.sid).consent_at) throw galat_(403, 'Berikan persetujuan data anak dahulu.'); const h = cerna_(c.token); hapus_('Sesi', s => s.id === h); return masuk_(a); }, MILIK);
rute_('GET', '/parent/threads', 'parent', c => { const out = []; semua_('Siswa', s => (s.parents || []).includes(c.u.id)).forEach(s => tutorDari_(s).forEach(t => out.push(utas_(s.id, t, c.u)))); return out; });

/* ---- admin ---- */
const PUSAT = { pusat:1 }, diCabang_ = (u, b) => !u.branch_id || b === u.branch_id;
const cabangUntuk_ = (u, v) => { const b = u.branch_id || v; if (!b || !ambil_('Cabang', b)) throw galat_(422, 'Pilih cabang.'); return b; };
const rujuk_ = (u, id, role) => { const x = ambil_('Pengguna', id); if (!x || (role && x.role !== role) || !diCabang_(u, x.branch_id)) throw galat_(404, 'Pengguna tidak ditemukan.'); return x; };
const namaCabang_ = id => { const b = id ? ambil_('Cabang', id) : null; return b ? b.name : null; }, cocok_ = (x, q) => !q || (x.name + ' ' + x.username).toLowerCase().includes(q.toLowerCase());
function barisSiswa_(u, q) { return urut_(semua_('Pengguna', x => x.role === 'student' && diCabang_(u, x.branch_id) && cocok_(x, q)), x => x.name.toLowerCase()).map(x => { const s = ambil_('Siswa', x.id), b = belajar_(x.id), sk = kemampuan_(x.id, b), v = sk.filter(k => k.score !== null); return Object.assign(pilih_(s, 'id nickname birth_date class_id unlocked_day level_locked start_day avatar photo_id consent_at consent_by consent_photo completed_at'), pilih_(x, 'name username phone active branch_id last_login'), { branch:namaCabang_(x.branch_id), class_name:kelasNama_(s.class_id), parents:s.parents || [], tutors:s.tutors || [], done:Object.keys(b.progress).length, last_at:b.stats.last, skills:sk.map(k => pilih_(k, 'skill level score label by')), avg:v.length ? Math.round(v.reduce((t, k) => t + k.score, 0) / v.length) : null }); }); }
rute_('GET', '/admin/dashboard', 'admin', c => {
  const u = c.u, n = r => semua_('Pengguna', x => x.role === r && x.active && diCabang_(u, x.branch_id)).length, st = barisSiswa_(u).filter(s => s.active), av = st.filter(s => s.avg !== null), ids = new Set(st.map(s => s.id)), cnt = {}, R = akt_().ringkas(6000).filter(r => r.finished_at && ids.has(r.student_id)); R.forEach(r => { const k = tanggal_(r.finished_at); cnt[k] = (cnt[k] || 0) + 1; });
  const daily = []; for (let i = 13; i >= 0; i--) { const d = tanggal_(Date.now() - i * 864e5); daily.push({ date:d, n:cnt[d] || 0 }); } const aktif = (r, b) => semua_('Pengguna', x => x.role === r && x.active && x.branch_id === b).length;
  return { students:n('student'), tutors:n('tutor'), parents:n('parent'), classes:semua_('Kelas', k => k.active && diCabang_(u, k.branch_id)).length, meetings:semua_('Pertemuan', m => m.ended_at && diCabang_(u, (ambil_('Pengguna', m.tutor_id) || {}).branch_id)).length, completed:st.filter(s => s.completed_at).length, average:av.length ? Math.round(av.reduce((t, s) => t + s.avg, 0) / av.length) : null, assessed:av.length,
    dist:SKILLS.map((k, i) => { const d = [0, 0, 0, 0]; st.forEach(s => { const l = s.skills[i].level; if (l !== null) d[l]++; }); return { skill:k.id, name:k.name, short:k.short, dist:d }; }), daily:daily,
    struggling:st.map(s => { const w = s.skills.filter(k => k.level !== null && k.level < 2).sort((a, b) => a.score - b.score)[0]; return w ? { id:s.id, name:s.name, branch:s.branch, skill:SKILLS.find(k => k.id === w.skill).name, label:w.label, score:w.score, by:w.by } : null; }).filter(Boolean).sort((a, b) => a.score - b.score).slice(0, 8), noConsent:st.filter(s => !s.consent_at).length, noTutor:st.filter(s => !s.tutors.length && !s.class_id).length,
    recent:turun_(R, r => r.finished_at).slice(0, 12).map(r => Object.assign(pilih_(r, 'finished_at stars total first_try via student_id day'), { nickname:panggilan_(r.student_id), title:r.via === 'tes_awal' ? 'Tes kemampuan awal' : judulRun_(r) })), branches:u.branch_id ? [] : urut_(semua_('Cabang', b => b.active), b => b.name).map(b => ({ id:b.id, name:b.name, students:aktif('student', b.id), tutors:aktif('tutor', b.id), classes:semua_('Kelas', k => k.active && k.branch_id === b.id).length })) };
});
rute_('GET', '/admin/lookups', 'admin', c => { const u = c.u, a = (r, k) => urut_(semua_('Pengguna', x => x.role === r && x.active && diCabang_(u, x.branch_id)), x => x.name.toLowerCase()).map(x => pilih_(x, k)); return { branches:urut_(semua_('Cabang', b => b.active && diCabang_(u, b.id)), b => b.name).map(b => pilih_(b, 'id name')), classes:urut_(semua_('Kelas', k => k.active && diCabang_(u, k.branch_id)), k => k.name).map(k => pilih_(k, 'id name branch_id')), tutors:a('tutor', 'id name branch_id'), parents:a('parent', 'id name username branch_id'), students:a('student', 'id name branch_id') }; });
const BR = { name:['text', { req:1, max:80, label:'Nama cabang' }], address:['text', { max:200 }], phone:['text', { max:30 }], active:['bool'] };
rute_('GET', '/admin/branches', 'admin', c => urut_(semua_('Cabang', b => diCabang_(c.u, b.id)), b => b.name).map(b => Object.assign(bersih_(b), { students:semua_('Pengguna', x => x.role === 'student' && x.active && x.branch_id === b.id).length, tutors:semua_('Pengguna', x => x.role === 'tutor' && x.active && x.branch_id === b.id).length })));
function cabang_(c, o) { const v = sah_(c.b, BR); if (cari_('Cabang', b => b !== o && b.name.toLowerCase() === v.name.toLowerCase())) throw galat_(422, 'Nama tersebut sudah dipakai. Pilih yang lain.'); return v; }
rute_('POST', '/admin/branches', 'admin', c => { const v = cabang_(c, null), b = tambah_('Cabang', Object.assign({ active:1 }, v)); catat_(c.u, 'menambah', 'cabang', b.id, v.name); return { id:b.id }; }, PUSAT);
rute_('PUT', '/admin/branches/:id', 'admin', c => { const b = ambil_('Cabang', c.p.id); if (!b) throw galat_(404, 'Cabang tidak ditemukan.'); const v = cabang_(c, b); ubah_('Cabang', b, v); catat_(c.u, 'mengubah', 'cabang', b.id, v.name); return { ok:1 }; }, PUSAT);

const AKUN = { name:['text', { req:1, max:80, label:'Nama' }], username:['text', USERNAME], phone:['text', { max:30 }], email:EMAIL, branch_id:['int', {}] };
const SISWA = { nickname:['text', { req:1, max:20, label:'Nama panggilan' }], birth_date:['date', { label:'Tanggal lahir' }], class_id:['int', {}], parents:['ids', { def:[] }], tutors:['ids', { def:[] }], consent:['bool'], consent_photo:['bool'] };
const aturanSandi_ = role => role === 'student' ? Object.assign({}, PW, { min:6 }) : PW, unik_ = (n, kecuali) => { const u = cariNama_(n); if (u && u !== kecuali) throw galat_(422, 'Nama tersebut sudah dipakai. Pilih yang lain.', undefined, { username:'Nama tersebut sudah dipakai. Pilih yang lain.' }); };
function hubungan_(u, v, cabang) { if (v.class_id && (ambil_('Kelas', v.class_id) || {}).branch_id !== cabang) throw galat_(422, 'Kelas tidak berada di cabang siswa.'); (v.parents || []).forEach(p => rujuk_(u, p, 'parent')); (v.tutors || []).forEach(p => rujuk_(u, p, 'tutor')); const o = {}; if (v.parents) o.parents = v.parents; if (v.tutors) o.tutors = v.tutors; return o; }
rute_('GET', '/admin/users', 'admin', c => {
  const role = c.q.role, q = String(c.q.q || ''); if (role === 'student') return barisSiswa_(c.u, q); if (!['admin', 'tutor', 'parent'].includes(role)) throw galat_(422, 'Peran tidak dikenal.');
  return urut_(semua_('Pengguna', x => x.role === role && diCabang_(c.u, x.branch_id) && cocok_(x, q)), x => x.name.toLowerCase()).map(x => Object.assign(pilih_(x, 'id name username phone email branch_id active last_login must_change specialization'), { branch:namaCabang_(x.branch_id), students:role === 'admin' ? '' : (role === 'tutor' ? siswaTutor_(x.id) : semua_('Siswa', s => (s.parents || []).includes(x.id)).map(s => s.id)).map(panggilan_).join(', ') }));
});
rute_('POST', '/admin/users', 'admin', c => {
  const u = c.u, role = c.b.role; if (!['admin', 'tutor', 'parent', 'student'].includes(role)) throw galat_(422, 'Peran tidak dikenal.'); const v = sah_(c.b, Object.assign({}, AKUN, { password:['text', aturanSandi_(role)] })), s = role === 'student' ? sah_(c.b, SISWA) : null, cabang = role === 'admin' && !u.branch_id && !v.branch_id ? null : cabangUntuk_(u, v.branch_id); unik_(v.username);
  const h = s ? hubungan_(u, s, cabang) : null, x = akunBaru_({ role:role, name:v.name, username:v.username, phone:v.phone || '', email:v.email || '', branch_id:cabang, password_hash:sandiBaru_(v.password), must_change:role === 'student' ? 0 : 1, specialization:role === 'tutor' ? String(c.b.specialization || '').slice(0, 120) : '' });
  if (s) { tambah_('Siswa', Object.assign({ id:x.id, nickname:s.nickname, birth_date:s.birth_date || null, avatar:'lebah', class_id:s.class_id || null, start_day:1, unlocked_day:1, level_locked:0, coins:0, collection:[], consent_at:s.consent ? kini_() : null, consent_by:s.consent ? 'Tertulis, dicatat ' + u.name : null, consent_photo:s.consent && s.consent_photo ? 1 : 0, parents:[], tutors:[] }, h)); if (!s.consent) (s.parents || []).forEach(p => beritahu_(p, 'Persetujuan data untuk ' + s.nickname, 'Setujui penggunaan data agar anak bisa mulai belajar.', '/ortu')); }
  catat_(u, 'menambah', role, x.id, v.name); return { id:x.id };
});
rute_('PUT', '/admin/users/:id', 'admin', c => {
  const u = c.u, x = rujuk_(u, c.p.id), v = sah_(c.b, Object.assign({}, AKUN, { password:['text', Object.assign({}, aturanSandi_(x.role), { req:0 })] })), s = x.role === 'student' ? sah_(c.b, SISWA) : null, cabang = x.role === 'admin' && !u.branch_id && !v.branch_id ? null : cabangUntuk_(u, v.branch_id);
  if (x.id === u.id && cabang !== u.branch_id) throw galat_(422, 'Cabang akun Anda sendiri tidak bisa diubah.'); if (x.role === 'admin' && !x.branch_id && cabang) adminTerakhir_(x); unik_(v.username, x); const h = s ? hubungan_(u, s, cabang) : null, ch = Object.keys(v).filter(k => k !== 'password' && String(v[k] === null ? '' : v[k]) !== String(x[k] === null ? '' : x[k]));
  const o = { name:v.name, username:v.username, phone:v.phone || '', email:v.email || '', branch_id:cabang }; if (x.role === 'tutor') o.specialization = String(c.b.specialization || '').slice(0, 120); if (v.password) { Object.assign(o, { password_hash:sandiBaru_(v.password), must_change:x.role === 'student' || x.id === u.id ? 0 : 1, failed:0, locked_until:null }); if (x.id !== u.id) hapus_('Sesi', z => z.user_id === x.id); } ubah_('Pengguna', x, o);
  if (s) { const z = ambil_('Siswa', x.id); ubah_('Siswa', z, Object.assign({ nickname:s.nickname, birth_date:s.birth_date || null, class_id:s.class_id || null }, s.consent && !z.consent_at ? { consent_at:kini_(), consent_by:'Tertulis, dicatat ' + u.name, consent_photo:s.consent_photo || 0 } : {}, h)); }
  catat_(u, 'mengubah', x.role, x.id, v.name + (ch.length ? ': ' + ch.join(', ') : '') + (v.password ? ' (kata sandi diganti)' : '')); return { ok:1 };
});
function adminTerakhir_(x) { if (x.role === 'admin' && !x.branch_id && semua_('Pengguna', a => a.role === 'admin' && !a.branch_id && a.active).length < 2) throw galat_(409, 'Harus ada minimal satu admin pusat yang aktif.'); }
rute_('PUT', '/admin/users/:id/active', 'admin', c => { const x = rujuk_(c.u, c.p.id), a = c.b.active ? 1 : 0; if (x.id === c.u.id) throw galat_(409, 'Akun yang sedang dipakai tidak bisa dinonaktifkan.'); if (!a) { adminTerakhir_(x); hapus_('Sesi', s => s.user_id === x.id); } ubah_('Pengguna', x, { active:a }); catat_(c.u, a ? 'mengaktifkan' : 'menonaktifkan', x.role, x.id, x.name); return { ok:1 }; });
rute_('DELETE', '/admin/users/:id', 'admin', c => {
  const x = rujuk_(c.u, c.p.id), id = x.id; if (id === c.u.id) throw galat_(409, 'Akun yang sedang dipakai tidak bisa dihapus.'); if (x.active) throw galat_(409, 'Nonaktifkan akun ini dahulu sebelum menghapusnya.'); if (c.b.confirm !== x.username) throw galat_(422, 'Ketik nama pengguna untuk memastikan.'); if (x.role === 'tutor' && cari_('Pertemuan', m => m.tutor_id === id)) throw galat_(409, 'Tutor ini punya riwayat pertemuan. Biarkan nonaktif agar riwayat siswa tetap utuh.');
  if (x.role === 'student') { semua_('Berkas', m => m.student_id === id).forEach(m => buangBerkas_(m.file)); ['Berkas', 'Catatan', 'Penilaian', 'Pesan', 'Jadwal'].forEach(n => hapus_(n, r => r.student_id === id)); hapus_('Siswa', r => r.id === id); hapus_('Belajar', r => r.id === id); akt_().hapusSiswa(id); semua_('Pertemuan', m => String(id) in (m.attendance || {})).forEach(m => { const h = Object.assign({}, m.attendance); delete h[id]; ubah_('Pertemuan', m, { attendance:h }); }); }
  if (x.role === 'parent' || x.role === 'tutor') { const k = x.role === 'parent' ? 'parents' : 'tutors', f = x.role + '_id'; semua_('Siswa', s => (s[k] || []).includes(id)).forEach(s => { const o = {}; o[k] = s[k].filter(p => p !== id); ubah_('Siswa', s, o); }); hapus_('Pesan', p => p[f] === id); }
  if (x.role === 'tutor') { semua_('Kelas', k => k.tutor_id === id).forEach(k => ubah_('Kelas', k, { tutor_id:null })); hapus_('Jadwal', j => j.tutor_id === id); }
  hapus_('Sesi', s => s.user_id === id); hapus_('Notifikasi', n => n.user_id === id); hapus_('Pengguna', p => p === x); catat_(c.u, 'menghapus', x.role, id, x.name); return { ok:1 };
});
rute_('PUT', '/admin/students/:sid/access', 'admin', c => { const v = sah_(c.b, { unlocked_day:['int', { req:1, min:1, max:32, label:'Hari' }], level_locked:['bool'] }); ubah_('Siswa', ambil_('Siswa', c.sid), { unlocked_day:v.unlocked_day, level_locked:v.level_locked || 0 }); catat_(c.u, 'mengatur level', 'siswa', c.sid, v); return { ok:1 }; }, MILIK);

/* ---- kelas & jadwal ---- */
const KLS = { name:['text', { req:1, max:80, label:'Nama kelas' }], branch_id:['int', {}], tutor_id:['int', {}], capacity:['int', { min:1, max:60, def:10, label:'Kapasitas' }], active:['bool'] };
const kelas_ = (u, id) => { const k = ambil_('Kelas', id); if (!k || !diCabang_(u, k.branch_id)) throw galat_(404, 'Kelas tidak ditemukan.'); return k; }, isiKelas_ = c => { const v = sah_(c.b, KLS); v.branch_id = cabangUntuk_(c.u, v.branch_id); if (v.tutor_id) rujuk_(c.u, v.tutor_id, 'tutor'); return v; };
rute_('GET', '/admin/classes', 'admin', c => urut_(semua_('Kelas', k => diCabang_(c.u, k.branch_id)), k => k.name).map(k => Object.assign(bersih_(k), { branch:namaCabang_(k.branch_id), tutor:nama_(k.tutor_id), students:semua_('Siswa', s => s.class_id === k.id && (ambil_('Pengguna', s.id) || {}).active).length })));
rute_('POST', '/admin/classes', 'admin', c => { const v = isiKelas_(c), k = tambah_('Kelas', Object.assign({ capacity:10, active:1 }, v)); catat_(c.u, 'menambah', 'kelas', k.id, v.name); return { id:k.id }; });
rute_('PUT', '/admin/classes/:id', 'admin', c => { const k = kelas_(c.u, c.p.id), v = isiKelas_(c); ubah_('Kelas', k, v); catat_(c.u, 'mengubah', 'kelas', k.id, v.name); return { ok:1 }; });
rute_('DELETE', '/admin/classes/:id', 'admin', c => { const k = kelas_(c.u, c.p.id); if (cari_('Siswa', s => s.class_id === k.id)) throw galat_(409, 'Pindahkan siswa dari kelas ini dahulu.'); hapus_('Jadwal', j => j.class_id === k.id); hapus_('Kelas', x => x === k); catat_(c.u, 'menghapus', 'kelas', k.id, k.name); return { ok:1 }; });
const JDW = { tutor_id:['int', { req:1, label:'Tutor' }], class_id:['int', {}], student_id:['int', {}], date:['date', { req:1, label:'Tanggal' }], start_time:['time', { req:1, label:'Jam mulai' }], end_time:['time', { req:1, label:'Jam selesai' }], note:['text', { max:200 }] };
function jadwal_(u, b, lewati) {
  const v = sah_(b, JDW); if (v.end_time <= v.start_time) throw galat_(422, 'Jam selesai harus setelah jam mulai.'); const t = rujuk_(u, v.tutor_id, 'tutor'); if (!v.class_id === !v.student_id) throw galat_(422, 'Pilih salah satu: kelas atau siswa.'); if (v.class_id) kelas_(u, v.class_id); else rujuk_(u, v.student_id, 'student');
  const x = cari_('Jadwal', j => j.tutor_id === v.tutor_id && j.date === v.date && j.start_time < v.end_time && j.end_time > v.start_time && j.id !== lewati && j.status !== 'batal'); if (x) throw galat_(409, 'Bentrok: tutor sudah punya jadwal ' + x.date + ' pukul ' + x.start_time + '–' + x.end_time + '.'); return Object.assign(v, { class_id:v.class_id || null, student_id:v.student_id || null, branch_id:t.branch_id, note:v.note || '' });
}
rute_('GET', '/admin/schedules', 'admin', c => { const a = String(c.q.from || '0000'), z = String(c.q.to || '9999'); return semua_('Jadwal', j => j.date >= a && j.date <= z && diCabang_(c.u, j.branch_id)).sort((x, y) => x.date.localeCompare(y.date) || x.start_time.localeCompare(y.start_time)).map(j => Object.assign(bersih_(j), { tutor:nama_(j.tutor_id), class_name:kelasNama_(j.class_id), student_name:panggilan_(j.student_id) })); });
rute_('POST', '/admin/schedules', 'admin', c => { const w = sah_(c.b, { weeks:['int', { min:1, max:26, label:'Jumlah minggu' }] }).weeks || 1; let id; for (let i = 0; i < w; i++) { const d = new Date(c.b.date + 'T00:00:00Z'); if (!isNaN(d)) d.setUTCDate(d.getUTCDate() + i * 7); id = tambah_('Jadwal', Object.assign({ status:'terjadwal' }, jadwal_(c.u, Object.assign({}, c.b, { date:isNaN(d) ? c.b.date : d.toISOString().slice(0, 10) })))).id; } catat_(c.u, 'menambah', 'jadwal', id, w + ' pertemuan mulai ' + c.b.date); return { id:id, count:w }; });
const jadwalku_ = c => { const j = ambil_('Jadwal', c.p.id); if (!j || !diCabang_(c.u, j.branch_id)) throw galat_(404, 'Jadwal tidak ditemukan.'); return j; };
rute_('PUT', '/admin/schedules/:id', 'admin', c => { const j = jadwalku_(c), v = jadwal_(c.u, c.b, j.id); if (['terjadwal', 'selesai', 'batal'].includes(c.b.status)) v.status = c.b.status; ubah_('Jadwal', j, v); catat_(c.u, 'mengubah', 'jadwal', j.id); return { ok:1 }; });
rute_('DELETE', '/admin/schedules/:id', 'admin', c => { const j = jadwalku_(c); hapus_('Jadwal', x => x === j); catat_(c.u, 'menghapus', 'jadwal', j.id); return { ok:1 }; });

/* ---- program, materi, tantangan ---- */
rute_('GET', '/admin/program', 'admin', () => { const n = {}; akt_().ringkas().forEach(r => { if (r.activity_id && r.finished_at) { const x = n[r.activity_id] || (n[r.activity_id] = [0, 0, 0]); x[0]++; x[1] += r.first_try; x[2] += r.total; } }); return { days:hariProgram_().map(d => ({ id:d.day, phase:d.phase, title:d.title, focus:d.focus })), activities:tantangan_().list.map(a => { const x = n[a.id] || [0, 0, 0]; return Object.assign(pilih_(a, 'id day_id pos type title instruction active custom'), { questions:a.q.length, plays:x[0], acc:x[2] ? Math.round(100 * x[1] / x[2]) : null }); }) }; });
rute_('PUT', '/admin/days/:id', 'admin', c => { const v = sah_(c.b, { title:['text', { req:1, max:60, label:'Judul' }], focus:['text', { max:120 }] }), d = hariProgram_().find(x => String(x.day) === c.p.id); if (!d) throw galat_(404, 'Hari tidak ditemukan.'); const o = ambil_('Hari', d.day), n = { title:v.title, focus:v.focus === undefined ? d.focus : v.focus }; if (o) ubah_('Hari', o, n); else tambah_('Hari', Object.assign({ id:d.day }, n)); catat_(c.u, 'mengubah', 'hari program', d.day, v.title); return { ok:1 }; }, PUSAT);
function tantanganku_(c) { const a = tantangan_().by.get(Number(c.p.id)); if (!a) throw galat_(404, 'Tantangan tidak ditemukan.'); return a; }
function ubahTantangan_(a, p) { const o = ambil_('Tantangan', a.id); if (o) ubah_('Tantangan', o, p); else tambah_('Tantangan', Object.assign(pilih_(a, 'id day_id pos type title instruction active'), { custom:0 }, p)); }
const butuhSuara_ = teks => ['lala', 'bimo'].forEach(v => { const id = v + '|teks:' + teks; if (!ambil_('Audio', id)) tambah_('Audio', { id:id, key:'teks:' + teks, voice:v, text:teks, source:'belum' }); });
rute_('PUT', '/admin/activities/:id', 'admin', c => { const a = tantanganku_(c), v = sah_(c.b, { title:['text', { req:1, max:60, label:'Judul' }], instruction:['text', { req:1, max:160, label:'Instruksi' }], active:['bool'] }); if (v.active === 0 && a.active && tantanganHari_(a.day_id).length <= 6) throw galat_(409, 'Setiap hari minimal memiliki 6 tantangan aktif.'); if (v.instruction !== a.instruction) butuhSuara_(v.instruction); ubahTantangan_(a, v); catat_(c.u, 'mengubah', 'tantangan', a.id, v.title); return { ok:1 }; }, PUSAT);
rute_('POST', '/admin/activities/:id/move', 'admin', c => { const a = tantanganku_(c), L = tantangan_().list.filter(x => x.day_id === a.day_id), o = L[L.indexOf(a) + (c.b.dir < 0 ? -1 : 1)]; if (o) { const p = a.pos, q = o.pos; ubahTantangan_(a, { pos:q }); ubahTantangan_(o, { pos:p }); } return { ok:1 }; }, PUSAT);
rute_('GET', '/admin/activities/:id/questions', 'admin', c => tantanganku_(c).q.map(q => Object.assign(pilih_(q, 'id pos kind skill item scored answer'), { soal:soalKeluar_(q) })));
rute_('POST', '/admin/activities', 'admin', c => {
  const v = sah_(c.b, { day_id:['int', { req:1, min:1, max:32, label:'Hari' }], title:['text', { req:1, max:60, label:'Judul' }], instruction:['text', { req:1, max:160, label:'Instruksi' }], kind:['text', { req:1, re:/^(pilih|susun)$/ }], skill:['text', { req:1, label:'Kemampuan' }] }), Q = c.b.questions; if (!SKILLS.some(s => s.id === v.skill)) throw galat_(422, 'Kemampuan tidak dikenal.'); if (!Array.isArray(Q) || !Q.length || Q.length > 15) throw galat_(422, 'Buat 1 sampai 15 soal.'); butuhSuara_(v.instruction);
  const qs = Q.map((q, i) => {
    const n = 'Soal ' + (i + 1), x = sah_(q, { ask:['text', { req:1, max:140, label:n + ': pertanyaan' }], answer:['text', { req:1, max:120, label:n + ': jawaban' }], img:['text', { max:30 }] }), key = 'teks:' + x.ask; butuhSuara_(x.ask); let p;
    if (v.kind === 'pilih') { const w = [].concat(q.wrong || []).map(s => String(s).trim().slice(0, 120)).filter(Boolean).slice(0, 3); if (!w.length || new Set(w.concat([x.answer])).size !== w.length + 1) throw galat_(422, n + ': isi pengecoh yang berbeda dari jawaban.'); p = { say:[key], prompt:x.img ? { ask:x.ask, img:x.img } : { ask:x.ask }, opts:acak_([x.answer].concat(w)).map(t => ({ v:t, t:t })), ans:x.answer }; }
    else { const b = x.answer.split(/[\s-]+/).filter(Boolean); if (b.length < 2) throw galat_(422, n + ': pisahkan bagian dengan strip (bo-la) atau spasi.'); p = { say:[key], sep:x.answer.includes(' ') ? 1 : 0, tiles:acak_(b), ans:b.join('|') }; if (x.img) p.img = x.img; } return { kind:v.kind, skill:v.skill, item:x.answer.replace(/-/g, ''), payload:p };
  });
  const a = tambah_('Tantangan', { day_id:v.day_id, pos:Math.max.apply(null, tantangan_().list.filter(x => x.day_id === v.day_id).map(x => x.pos)) + 1, type:v.kind === 'pilih' ? 'tebak' : 'susun', title:v.title, instruction:v.instruction, active:1, custom:1, questions:qs }); catat_(c.u, 'menambah', 'tantangan', a.id, v.title); return { id:a.id };
}, PUSAT);
rute_('DELETE', '/admin/activities/:id', 'admin', c => { const a = tantangan_().by.get(Number(c.p.id)); if (!a || !a.custom) throw galat_(409, 'Tantangan bawaan hanya bisa dinonaktifkan.'); if (akt_().ringkas().some(r => r.activity_id === a.id)) throw galat_(409, 'Tantangan ini sudah dikerjakan siswa. Nonaktifkan saja.'); hapus_('Tantangan', x => x.id === a.id); catat_(c.u, 'menghapus', 'tantangan', a.id, a.title); return { ok:1 }; }, PUSAT);

/* ---- audio & gambar: daftar bawaan ada di aplikasi, server hanya menyimpan penggantinya ---- */
rute_('GET', '/admin/audio', 'admin', () => semua_('Audio').map(bersih_));
rute_('POST', '/admin/audio/:id', 'admin', c => { const m = /^(?:(lala|bimo)\|((?:nama|huruf|fonik|bunyi|suku|kata|angka|hitung|teks):.{1,300})|(wawa)\|((?:umpan|hadiah):.{1,60}))$/.exec(c.p.id); if (!m) throw galat_(404, 'Audio tidak ditemukan.'); const f = simpanBerkas_(c.b, 'audio'), a = ambil_('Audio', c.p.id), o = { file:f.file, source:'rekaman', updated_at:kini_() }; if (a) { if (a.file) buangBerkas_(a.file); ubah_('Audio', a, o); } else tambah_('Audio', Object.assign({ id:c.p.id, voice:m[1] || m[3], key:m[2] || m[4], text:(m[2] || m[4]).replace(/^[a-z]+:/, '') }, o)); catat_(c.u, 'mengganti', 'audio', '', c.p.id.slice(0, 120)); return { file:f.file }; }, PUSAT);
rute_('DELETE', '/admin/audio/:id', 'admin', c => { const a = ambil_('Audio', c.p.id); if (a) { if (a.file) buangBerkas_(a.file); ubah_('Audio', a, { file:null, source:'belum', updated_at:kini_() }); catat_(c.u, 'mengembalikan', 'audio', '', a.text); } return { ok:1 }; }, PUSAT);
rute_('GET', '/admin/images', 'admin', () => semua_('Gambar').map(g => ({ key:g.id, file:g.file })));
rute_('POST', '/admin/images/:key', 'admin', c => { if (!/^[a-z0-9_]{1,40}$/.test(c.p.key)) throw galat_(404, 'Gambar tidak ditemukan.'); const f = simpanBerkas_(c.b, 'image'), g = ambil_('Gambar', c.p.key), o = { file:f.file, updated_at:kini_() }; if (g) { if (g.file) buangBerkas_(g.file); ubah_('Gambar', g, o); } else tambah_('Gambar', Object.assign({ id:c.p.key }, o)); catat_(c.u, 'mengganti', 'gambar', c.p.key); return f; }, PUSAT);
rute_('DELETE', '/admin/images/:key', 'admin', c => { const g = ambil_('Gambar', c.p.key); if (g) { if (g.file) buangBerkas_(g.file); hapus_('Gambar', x => x === g); catat_(c.u, 'mengembalikan', 'gambar', c.p.key); } return { ok:1 }; }, PUSAT);

/* ---- laporan, pengaturan, riwayat, cadangan ---- */
rute_('GET', '/admin/report', 'admin', c => { const S = barisSiswa_(c.u), ids = new Set(S.map(s => s.id)), nm = {}; S.forEach(s => { nm[s.id] = s.name; const b = belajar_(s.id), k = kemampuan_(s.id, b); s.focus = saran_(s.id, b, k).focusName; s.land = fase_(s.unlocked_day).land; }); return { students:S, runs:turun_(akt_().ringkas(20000).filter(r => r.finished_at && ids.has(r.student_id)), r => r.finished_at).map(r => [r.finished_at, nm[r.student_id], r.day, r.via === 'tes_awal' ? 'Tes kemampuan awal' : judulRun_(r), r.via, r.total, r.first_try, r.stars, Math.round(r.ms / 1000)]), notes:semua_('Catatan', n => ids.has(n.student_id)).reverse().map(n => [n.created_at, nm[n.student_id], nama_(n.tutor_id), n.score, n.summary, n.home]) }; });
rute_('GET', '/admin/settings', 'admin', () => setelan_());
rute_('PUT', '/admin/settings', 'admin', c => {
  const n = (label, min, max) => ['int', { req:1, min:min, max:max, label:label }], v = sah_(c.b, { org_name:['text', { req:1, max:60, label:'Nama lembaga' }], timezone:['text', { req:1, re:/^Asia\/(Jakarta|Makassar|Jayapura)$/, msg:'Zona waktu tidak dikenal.' }], pass_accuracy:n('Ketepatan minimal', 0, 100), pass_activities:n('Aktivitas minimal', 10, 100), level_mulai:n('Batas Mulai berkembang', 1, 97), level_sesuai:n('Batas Berkembang sesuai target', 2, 98), level_mahir:n('Batas Mahir', 3, 100), min_answers:n('Jawaban minimal', 3, 30), coins_per_star:n('Koin per bintang', 0, 50) });
  if (!(v.level_mulai < v.level_sesuai && v.level_sesuai < v.level_mahir)) throw galat_(422, 'Batas tingkat harus berurutan naik.'); Object.keys(BAWAAN).forEach(k => { const o = ambil_('Pengaturan', k); if (o) ubah_('Pengaturan', o, { value:v[k] }); else tambah_('Pengaturan', { id:k, value:v[k] }); }); catat_(c.u, 'mengubah', 'pengaturan', '', v); _set = null; return setelan_();
}, PUSAT);
rute_('GET', '/admin/audit', 'admin', c => { const q = String(c.q.q || '').toLowerCase(); return semua_('Riwayat', a => diCabang_(c.u, a.branch_id) && (!q || (a.entity + ' ' + a.user_name + ' ' + a.detail).toLowerCase().includes(q))).slice(-200).reverse().map(bersih_); });
const POLA_CADANGAN = /^wahana-cadangan-\d{4}-\d\d-\d\d-\d{6}$/;
function daftarCadangan_() { const out = [], it = folderCadangan_().getFiles(); while (it.hasNext()) { const f = it.next(); if (POLA_CADANGAN.test(f.getName())) out.push({ file:f.getName(), id:f.getId(), at:f.getDateCreated().toISOString() }); } return turun_(out, x => x.file); }
function buatCadangan_() { const n = 'wahana-cadangan-' + Utilities.formatDate(new Date(), setelan_().timezone, 'yyyy-MM-dd-HHmmss'); DriveApp.getFileById(SPREADSHEET_ID).makeCopy(n, folderCadangan_()); daftarCadangan_().slice(14).forEach(x => DriveApp.getFileById(x.id).setTrashed(true)); return n; }
rute_('GET', '/admin/backups', 'admin', () => daftarCadangan_().map(x => ({ file:x.file, at:x.at, size:0 })), PUSAT);
rute_('POST', '/admin/backups', 'admin', c => { const f = buatCadangan_(); catat_(c.u, 'membuat', 'cadangan', '', f); return { file:f }; }, PUSAT);
rute_('GET', '/admin/backups/:file', 'admin', c => { const x = daftarCadangan_().find(b => b.file === c.p.file); if (!x) throw galat_(404, 'Cadangan tidak ditemukan.'); return { url:'https://docs.google.com/spreadsheets/d/' + x.id + '/edit' }; }, PUSAT);

/* =====================================================================
 * 8. PINTU MASUK
 * ===================================================================== */
function tangani_(r) {
  mulaiPermintaan_();
  try {
    const m = String(r.m || 'GET'), utuh = String(r.p || ''), i = utuh.indexOf('?'), jalan = i < 0 ? utuh : utuh.slice(0, i), q = {}; if (i >= 0) utuh.slice(i + 1).split('&').forEach(s => { const k = s.split('='); q[decodeURIComponent(k[0])] = decodeURIComponent((k[1] || '').replace(/\+/g, ' ')); });
    let R, x; for (const y of RUTE) { if (y.m === m && (x = y.re.exec(jalan))) { R = y; break; } } if (!R) throw galat_(404, 'Alamat tidak ditemukan.');
    const token = typeof r.t === 'string' ? r.t.slice(0, 100) : '', c = { b:r.b && typeof r.b === 'object' ? r.b : {}, q:q, p:{}, token:token }; R.nama.forEach((k, j) => { c.p[k] = decodeURIComponent(x[j + 1]); });
    if (m !== 'GET' && !R.o.lepas) kunci_();
    if (R.peran !== null) {
      c.u = penggunaDari_(token); if (!c.u) throw galat_(401, 'Silakan masuk dahulu.'); if (c.u.must_change && !R.o.sandi) throw galat_(403, 'Ganti kata sandi awal dahulu.', 'ganti_sandi');
      if (R.peran && !R.peran.split(',').includes(c.u.role)) throw galat_(403, 'Anda tidak punya akses ke bagian ini.'); if (R.o.pusat && c.u.branch_id) throw galat_(403, 'Hanya admin pusat yang dapat mengubah bagian ini.');
      if (c.p.sid) { c.sid = Number(c.p.sid); if (!R.o.milik || !bolehLihat_(c.u, c.sid)) throw galat_(404, 'Siswa tidak ditemukan.'); }
    }
    const d = R.f(c); simpan_(); if (d && d._galat) throw d._galat; return { s:200, d:d };
  } catch (e) { if (!e.status || e.status >= 500) console.error(e.stack || e); return { s:e.status || 500, d:{ error:e.status ? e.message : 'Terjadi gangguan di server. Coba lagi.', code:e.kode, fields:e.fields } }; }
  finally { if (_kunci) { _kunci.releaseLock(); _kunci = null; } _terkunci = false; }
}
function doPost(e) { let r; try { r = JSON.parse(e.postData.contents); } catch (x) { r = {}; } return ContentService.createTextOutput(JSON.stringify(tangani_(r || {}))).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return ContentService.createTextOutput('Server Wahana Smart Reading aktif. Salin alamat halaman ini (berakhiran /exec) ke berkas config.js di GitHub.'); }

/* =====================================================================
 * 9. DIJALANKAN DARI EDITOR APPS SCRIPT
 * ===================================================================== */
/** Jalankan sekali: membuat sheet, folder Drive, cadangan harian, dan kode penyiapan. Aman dijalankan ulang. */
function siapkan() {
  mulaiPermintaan_(); const ss = buku_();
  Object.keys(TABEL).forEach(n => { // periksa semua dulu sebelum mengubah apa pun
    const s = ss.getSheetByName(n); if (!s || s.getLastRow() === 0) return; const w = KOLOM[n].map(c => c.n), h = s.getRange(1, 1, 1, w.length).getValues()[0]; if (w.some((x, i) => String(h[i]) !== x)) throw new Error('Sheet "' + n + '" sudah berisi data lain. Ganti nama sheet itu dahulu, lalu jalankan siapkan() lagi.');
  });
  Object.keys(TABEL).forEach(n => { let s = ss.getSheetByName(n); const w = KOLOM[n].length; if (!s) s = ss.insertSheet(n); if (s.getMaxColumns() < w) s.insertColumnsAfter(s.getMaxColumns(), w - s.getMaxColumns()); if (s.getLastRow() === 0) { s.getRange(1, 1, s.getMaxRows(), w).setNumberFormat('@'); s.getRange(1, 1, 1, w).setValues([KOLOM[n].map(c => c.n)]).setFontWeight('bold').setBackground('#ffc91f'); s.setFrozenRows(1); } });
  SpreadsheetApp.flush(); tembolok_().remove('versi'); folderMedia_(); folderCadangan_();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'tugasHarian')) ScriptApp.newTrigger('tugasHarian').timeBased().everyDays(1).atHour(2).create();
  mulaiPermintaan_(); if (adaAdmin_()) { console.log('Siap. Akun admin sudah ada, tidak perlu kode penyiapan.'); return; }
  let k = properti_().getProperty('KODE_PENYIAPAN'); if (!k) { k = Utilities.getUuid().replace(/\D/g, '').slice(0, 6).padEnd(6, '7'); properti_().setProperty('KODE_PENYIAPAN', k); } console.log('Siap. KODE PENYIAPAN: ' + k);
}
/** Berjalan otomatis setiap dini hari: cadangan, lalu membersihkan sesi dan notifikasi lama yang sudah dibaca. */
function tugasHarian() { mulaiPermintaan_(); try { buatCadangan_(); kunci_(); const k = kini_(), l = new Date(Date.now() - 90 * 864e5).toISOString(); hapus_('Sesi', s => s.expires_at < k); hapus_('Notifikasi', n => n.read_at && n.created_at < l); simpan_(); } finally { if (_kunci) _kunci.releaseLock(); _kunci = null; _terkunci = false; } }
