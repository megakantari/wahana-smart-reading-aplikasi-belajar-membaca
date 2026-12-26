# Memasang versi Google (Apps Script + GitHub Pages)

Tampilan aplikasi dibuka dari GitHub Pages. Data disimpan di Google Spreadsheet, foto dan rekaman di folder Google Drive privat.

## 1. Pasang server di Google

1. Buka spreadsheet yang akan dipakai. Lewat tombol **Bagikan**, pastikan aksesnya **Dibatasi**. Data anak disimpan di sini, jadi jangan pakai "Siapa saja yang memiliki link".
2. Pilih **Ekstensi → Apps Script**.
3. Hapus isi `Kode.gs` (atau `Code.gs`), lalu tempel seluruh isi berkas **Kode.gs siap tempel**. Simpan.
   - Bila memakai berkas dari repositori ini: isi `SPREADSHEET_ID` di `apps-script/Kode.gs`, lalu buat berkas kedua bernama `Materi` dan tempel isi `apps-script/Materi.gs`.
4. Buka **Setelan proyek** (ikon gerigi) dan pastikan runtime **V8** aktif.
5. Kembali ke editor, pilih fungsi **`siapkan`**, lalu klik **Jalankan**.
6. Google meminta izin. Bila muncul "Google belum memverifikasi aplikasi ini", pilih **Lanjutan → Buka (nama proyek)**. Pesan ini wajar untuk skrip buatan sendiri.
7. Di log muncul **KODE PENYIAPAN** enam angka. Catat, dan jangan dibagikan.

`siapkan` membuat 20 sheet, folder Drive, dan cadangan otomatis tiap dini hari. Aman dijalankan ulang dan tidak menimpa sheet lain.

## 2. Terbitkan server

1. **Terapkan (Deploy) → Penerapan baru → Aplikasi web**.
2. *Jalankan sebagai*: **Saya**. *Yang memiliki akses*: **Siapa saja** (bukan "Siapa saja yang memiliki Akun Google").
3. Salin alamat yang berakhiran **`/exec`**.

"Siapa saja" hanya berarti alamatnya bisa dihubungi. Data tetap memerlukan akun dan kata sandi aplikasi, dan spreadsheet tetap tertutup.

## 3. Hubungkan tampilan

1. Di GitHub, buka **`docs/config.js`**, klik ikon pensil, lalu tempel alamat tadi:
   ```js
   window.WAHANA = {
     API_URL: 'https://script.google.com/macros/s/…/exec'
   };
   ```
2. **Commit changes**.
3. **Settings → Pages → Deploy from a branch**, pilih **main** dan folder **/docs**, lalu **Save**.
4. Tunggu beberapa menit, lalu buka alamat Pages yang ditampilkan di sana.
5. Masukkan KODE PENYIAPAN dan buat akun admin pusat.

Pada akun GitHub gratis, Pages hanya berjalan untuk repositori **publik**. Tidak ada data anak atau kata sandi di repositori ini.

## Halaman

| Berkas | Isi |
|---|---|
| `index.html` | Masuk, penyiapan pertama, ganti kata sandi |
| `siswa.html` | Dunia belajar anak |
| `tutor.html` | Kelas, mode mengajar, penilaian |
| `orangtua.html` | Perkembangan anak dan pesan |
| `admin.html` | Pengelolaan seluruh aplikasi |
| `proyektor.html` | Layar besar saat mengajar |
| `laporan.html` | Laporan siap cetak atau PDF |
| `sertifikat.html` | Sertifikat siap cetak atau PDF |

Cukup bagikan alamat utamanya. Setelah masuk, setiap orang dibawa ke halamannya.

## Memperbarui kode

- **Kode.gs berubah:** tempel yang baru, lalu **Terapkan → Kelola penerapan → ikon pensil → Versi: Versi baru → Terapkan**. Dengan cara ini alamat `/exec` tidak berubah. "Penerapan baru" membuat alamat lain.
- **Suara berubah:** ganti berkasnya di `client/public/audio/`, `npm run audio`, lalu `npm run build:gas`. Lihat `tools/audio/README.md`.
- **Tampilan berubah:** `npm install && npm run build:gas`, lalu commit folder `docs/`.

## Yang perlu diketahui

- **Jangan mengubah urutan kolom, judul kolom, atau isi sheet secara langsung.** Ubah lewat aplikasi. Membaca dan menyalin boleh.
- Setiap permintaan ke Google biasanya memakan satu sampai beberapa detik. Permainan tidak menunggu itu, karena soal dan suara sudah ada di perangkat.
- Pada mode mengajar, layar proyektor di komputer tutor berubah seketika. Perangkat anak menyusul beberapa detik.
- Google membatasi jumlah permintaan yang berjalan bersamaan dan waktu jalan skrip harian. Bila banyak kelas belajar serentak dan sering muncul "server sibuk", pakailah versi server sendiri.
- Cadangan spreadsheet disimpan 14 salinan di Drive. Foto dan rekaman tidak ikut disalin.

## Bila ada masalah

| Gejala | Periksa |
|---|---|
| "Satu langkah lagi" | `docs/config.js` belum diisi, atau Pages belum selesai memperbarui |
| "Belum tersambung ke server" | Akses penerapan harus **Siapa saja**, dan alamat harus `/exec`, bukan `/dev` |
| Kode penyiapan ditolak | Jalankan `siapkan` lagi, kodenya tampil di log |
| Perubahan Kode.gs tidak terasa | Penerapan belum dinaikkan ke versi baru |
