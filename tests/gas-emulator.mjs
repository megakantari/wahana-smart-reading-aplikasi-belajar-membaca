// Tiruan layanan Google Apps Script untuk menguji apps-script/*.gs tanpa akun Google. Sengaja ketat pada batas asli Google.
import vm from 'node:vm'; import fs from 'node:fs'; import crypto from 'node:crypto'; import http from 'node:http'; import path from 'node:path';
const ID = 'spreadsheet-uji-0123456789'; const sb = b => [...b].map(x => x > 127 ? x - 256 : x), A1 = s => { const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(s), n = c => [...c].reduce((t, x) => t * 26 + x.charCodeAt(0) - 64, 0); return [+m[2], n(m[1]), +m[4] - +m[2] + 1, n(m[3]) - n(m[1]) + 1]; };
export function emulator() {
  const sheets = new Map(), files = new Map(), props = new Map(), cache = new Map(), triggers = [], log = [], stat = { baca:0, tulis:0, buka:0 }; let terkunci = false;
  class Sheet {
    constructor(n) { this.n = n; this.v = []; this.f = []; this.max = 1000; this.mc = 26; }
    getName() { return this.n; } getMaxRows() { return this.max; } getMaxColumns() { return this.mc; } setFrozenRows() {} insertColumnsAfter(_, k) { this.mc += k; } insertRowsAfter(a, k) { if (a !== this.max) throw new Error('hanya di akhir'); this.max += k; }
    getLastRow() { for (let i = this.v.length; i > 0; i--) if (this.v[i - 1]?.some(x => x !== '' && x !== undefined)) return i; return 0; }
    getRangeList(l) { return { clearContent:() => { stat.tulis++; l.forEach(a => { const [r, c, h, w] = A1(a); for (let i = 0; i < h; i++) for (let j = 0; j < w; j++) if (this.v[r - 1 + i]) this.v[r - 1 + i][c - 1 + j] = ''; }); } }; }
    getRange(r, c, h = 1, w = 1) {
      if (r < 1 || c < 1 || h < 1 || w < 1 || r + h - 1 > this.max || c + w - 1 > this.mc) throw new Error(`Rentang di luar sheet ${this.n}: ${r},${c},${h},${w}`);
      const S = this, R = { getValues:() => { stat.baca++; return Array.from({ length:h }, (_, i) => Array.from({ length:w }, (_, j) => S.v[r - 1 + i]?.[c - 1 + j] ?? '')); }, setNumberFormat:x => { for (let i = 0; i < h; i++) { const f = S.f[r - 1 + i] ||= []; for (let j = 0; j < w; j++) f[c - 1 + j] = x; } return R; }, setFontWeight:() => R, setBackground:() => R,
        setValues:v => { stat.tulis++; if (v.length !== h || v.some(x => x.length !== w)) throw new Error('Ukuran data tidak sama dengan rentang'); v.forEach((row, i) => row.forEach((x, j) => { if (typeof x === 'string') { if (x.length > 50000) throw new Error('Sel melebihi 50000 karakter'); if (/^[=+]/.test(x)) throw new Error('RUMUS: ' + x); if (S.f[r - 1 + i]?.[c - 1 + j] !== '@') { if (/^-?\d+(\.\d+)?$/.test(x)) x = Number(x); else if (/^\d{4}-\d\d-\d\d/.test(x)) x = new Date(x); } } (S.v[r - 1 + i] ||= [])[c - 1 + j] = x; })); return R; } }; return R;
    }
  }
  const salin = m => new Map([...m].map(([k, s]) => { const x = new Sheet(k); Object.assign(x, structuredClone({ v:s.v, f:s.f, max:s.max, mc:s.mc })); return [k, x]; }));
  const file = o => ({ getId:() => o.id, getName:() => o.name, isTrashed:() => !!o.trash, setTrashed:t => { o.trash = t; }, getDateCreated:() => o.at, getBlob:() => o.blob, makeCopy:(n, d) => { const c = { id:crypto.randomUUID(), name:n, at:new Date(), dir:d.getId(), sheets:salin(sheets) }; files.set(c.id, c); return file(c); } });
  const folder = o => ({ ...file(o), createFile:b => { const f = { id:'f-' + crypto.randomUUID(), name:b.name, blob:b, at:new Date(), dir:o.id }; files.set(f.id, f); return file(f); }, getFiles:() => { const l = [...files.values()].filter(f => f.dir === o.id && !f.trash); return { hasNext:() => l.length > 0, next:() => file(l.shift()) }; } });
  const blob = (d, mime, name) => ({ name, getBytes:() => typeof d === 'string' ? sb(Buffer.from(d, 'utf8')) : d, getContentType:() => mime });
  files.set(ID, { id:ID, name:'Data', at:new Date() }); sheets.set('Sheet1', new Sheet('Sheet1'));
  const g = {
    console:{ log:(...a) => log.push(a.join(' ')), error:(...a) => { log.push('GALAT ' + a.join(' ')); if (process.env.GAS_LOG) console.error(...a); } },
    SpreadsheetApp:{ openById:id => { stat.buka++; if (id !== ID) throw new Error('ID salah'); return { getSheetByName:n => sheets.get(n) || null, insertSheet:n => { const s = new Sheet(n); sheets.set(n, s); return s; } }; }, flush() {} },
    CacheService:{ getScriptCache:() => ({ get:k => { const c = cache.get(k); return c && c[1] > Date.now() ? c[0] : null; }, put:(k, v, s = 600) => { if (typeof v !== 'string' || Buffer.byteLength(v) > 102400) throw new Error('Nilai cache terlalu besar'); if (k.length > 250) throw new Error('Kunci cache terlalu panjang'); if (s > 21600) throw new Error('Waktu cache terlalu lama'); cache.set(k, [v, Date.now() + s * 1000]); }, remove:k => cache.delete(k) }) },
    PropertiesService:{ getScriptProperties:() => ({ getProperty:k => props.get(k) ?? null, setProperty:(k, v) => { if (String(v).length > 9000) throw new Error('Properti terlalu besar'); props.set(k, String(v)); }, deleteProperty:k => props.delete(k) }) },
    LockService:{ getScriptLock:() => ({ tryLock:() => { if (terkunci) return false; return (terkunci = true); }, releaseLock:() => { terkunci = false; } }) },
    DriveApp:{ createFolder:n => { const f = { id:'d-' + crypto.randomUUID(), name:n, at:new Date() }; files.set(f.id, f); return folder(f); }, getFolderById:i => { if (!files.has(i)) throw new Error('tidak ada'); return folder(files.get(i)); }, getFileById:i => { if (!files.has(i) || files.get(i).trash) throw new Error('tidak ada'); return file(files.get(i)); } },
    ScriptApp:{ getProjectTriggers:() => triggers.map(t => ({ getHandlerFunction:() => t })), newTrigger:f => { const t = { timeBased:() => t, everyDays:() => t, atHour:() => t, create:() => triggers.push(f) }; return t; } },
    ContentService:{ MimeType:{ JSON:'application/json' }, createTextOutput:t => ({ t, setMimeType() { return this; } }) },
    Utilities:{ DigestAlgorithm:{ SHA_256:'sha256' }, Charset:{ UTF_8:'utf8' }, computeDigest:(a, s) => sb(crypto.createHash(a).update(String(s), 'utf8').digest()), getUuid:() => crypto.randomUUID(), newBlob:blob, base64Encode:b => Buffer.from(b.map(x => x & 255)).toString('base64'), base64Decode:s => { if (!/^[A-Za-z0-9+/]*=*$/.test(s)) throw new Error('base64'); return sb(Buffer.from(s, 'base64')); },
      formatDate:(d, tz, p) => { const o = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone:tz, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' }).formatToParts(d).map(x => [x.type, x.value])); return p.replace('yyyy', o.year).replace('MM', o.month).replace('dd', o.day).replace('HH', o.hour).replace('mm', o.minute).replace('ss', o.second); } },
  };
  const dir = path.resolve(import.meta.dirname, '../apps-script'), muat = () => { const c = vm.createContext({ ...g }); for (const f of process.env.GAS_FILES?.split(',') || ['Kode.gs', 'Materi.gs']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8').replace(/const SPREADSHEET_ID = '[^']*'/, `const SPREADSHEET_ID = '${ID}'`), c, { filename:f }); return c; };
  let ctx = muat(); // Google memulai ulang skrip setiap permintaan; di sini dimuat ulang lewat mulaiUlang()
  const post = isi => ctx.doPost({ postData:{ contents:isi } }).t;
  return { sheets, files, props, cache, log, stat, triggers, run:f => ctx[f](), call:r => JSON.parse(post(JSON.stringify(r))), post, mulaiUlang:() => { cache.clear(); ctx = muat(); }, kunci:v => { terkunci = v; }, dump:() => JSON.stringify([...sheets].map(([k, s]) => [k, s.v])), kode:() => props.get('KODE_PENYIAPAN') };
}
// Meniru script.google.com: domain berbeda, jawaban lewat pengalihan 302, tidak melayani preflight CORS.
export function layani(emu, { tunda = 0 } = {}) {
  const jawab = new Map(); const srv = http.createServer((q, s) => {
    if (q.method === 'POST' && q.url === '/exec') { let b = ''; q.setEncoding('utf8'); q.on('data', d => { b += d; }).on('end', () => setTimeout(() => { const i = crypto.randomUUID(); jawab.set(i, emu.post(b)); s.writeHead(302, { Location:'/echo?i=' + i, 'Access-Control-Allow-Origin':'*' }).end(); }, tunda)); return; }
    if (q.method === 'GET' && q.url.startsWith('/echo?i=')) { const i = q.url.slice(8), t = jawab.get(i); jawab.delete(i); return s.writeHead(t ? 200 : 404, { 'Access-Control-Allow-Origin':'*', 'Content-Type':'application/json; charset=utf-8' }).end(t); } s.writeHead(405).end();
  }); return new Promise(r => srv.listen(0, () => r({ srv, url:`http://127.0.0.1:${srv.address().port}/exec` })));
}
