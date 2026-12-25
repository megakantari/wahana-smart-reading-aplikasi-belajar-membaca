// Menggabungkan Kode.gs dan Materi.gs menjadi satu berkas yang sudah berisi ID spreadsheet. Pakai: npm run kode:gas -- ID_SPREADSHEET
import fs from 'node:fs'; const id = process.argv[2] || ''; if (!/^[\w-]{30,}$/.test(id)) { console.error('Tulis ID spreadsheet: npm run kode:gas -- ID_SPREADSHEET'); process.exit(1); }
const D = 'apps-script/', k = fs.readFileSync(D + 'Kode.gs', 'utf8'), s = k.replace('TEMPEL_ID_SPREADSHEET_DI_SINI', id); if (s === k) throw new Error('Tempat ID tidak ditemukan.');
fs.mkdirSync(D + 'siap-tempel', { recursive:true }); fs.writeFileSync(D + 'siap-tempel/Kode.gs', s.trimEnd() + '\n\n' + fs.readFileSync(D + 'Materi.gs', 'utf8')); console.log('Siap: apps-script/siap-tempel/Kode.gs');
