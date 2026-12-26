# Wahana Smart Reading – Petualangan Membaca 32 Hari

Aplikasi belajar membaca eksklusif Wahana Edukasi. *Belajar Membaca Jadi Petualangan Seru!*

## Dua cara memakai

| | Google (Apps Script + Spreadsheet) | Server sendiri (Node) |
|---|---|---|
| Tampilan | `docs/`, lewat GitHub Pages | `dist/` |
| Server | `apps-script/Kode.gs` | `server/` |
| Data | Google Spreadsheet dan Drive | SQLite |
| Panduan | **[PANDUAN-APPS-SCRIPT.md](PANDUAN-APPS-SCRIPT.md)** | di bawah ini |

Tampilannya sama. Datanya terpisah, jadi pilih salah satu.

## Menjalankan server sendiri

Butuh Node.js 22.

```bash
npm install
npm run build
npm start
```

Buka `http://localhost:3000`. Saat pertama kali, terminal menampilkan **KODE PENYIAPAN** enam angka. Masukkan kode itu di layar untuk membuat akun admin pusat. Aplikasi mulai kosong, tanpa data contoh.

Urutan awal: admin membuat akun **tutor** → **kelas** → **orang tua** → **siswa** (hubungkan di formulir siswa). Orang tua masuk dan memberi persetujuan, lalu anak bisa belajar.

## Dipakai sungguhan (daring)

Jalankan di server dengan domain sendiri. HTTPS **wajib** supaya aplikasi bisa dipasang di layar utama HP dan dipakai tanpa internet.

```bash
echo "DOMAIN=belajar.contoh.id" > .env
docker compose up -d --build
docker compose logs app        # melihat kode penyiapan
```

Memasang di HP: buka alamatnya, lalu Android/Chrome *Instal aplikasi*, iPhone/Safari *Bagikan → Tambah ke Layar Utama*.

| Variabel | Kegunaan |
|---|---|
| `PORT` | Port server (3000) |
| `DATA_DIR` | Folder basis data, foto, rekaman, cadangan (`data`) |
| `TZ` | Zona waktu, isi `Asia/Jakarta` (atau `Asia/Makassar`, `Asia/Jayapura`) |
| `TRUST_PROXY` | Isi `1` bila di belakang Caddy/Nginx |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Opsional, membuat admin pertama tanpa layar penyiapan |
| `SETUP_CODE` | Opsional, menentukan sendiri kode penyiapan |

## Cadangan dan pemulihan

Basis data dicadangkan otomatis setiap hari ke `DATA_DIR/backups`; admin pusat bisa membuat dan mengunduhnya di *Level & pengaturan*. Foto dan rekaman ada di `DATA_DIR/media`, **tidak ikut** di berkas cadangan basis data, jadi salin seluruh `DATA_DIR` ke tempat lain secara berkala. Memulihkan: hentikan aplikasi, hapus `wahana.db-wal` dan `wahana.db-shm`, ganti `wahana.db` dengan berkas cadangan, jalankan lagi.

## Suara

| Tokoh | Peran |
|---|---|
| Kak Lala | narator perempuan muda, ceria dan lembut |
| Kak Bimo | narator laki-laki muda, hangat dan bersemangat |
| Wawa si lebah | umpan balik benar dan salah, penghargaan, naik level |

Semua ucapan (858 teks, 1.704 berkas termasuk 9 efek) adalah berkas MP3 di `client/public/audio/`, dikelompokkan menurut tokoh dan jenis materi. Tidak ada biaya per pemakaian dan tidak ada data anak yang dikirim keluar. Suaranya **sintetis**, bukan rekaman orang; dengarkan dulu, terutama bunyi fonik, sebelum dipakai mengajar. Untuk menggantinya: admin → *Audio & gambar*, lalu **rekam** atau **unggah**. Rekaman baru langsung dipakai di seluruh aplikasi.

Anak mengatur suara dari tombol di kanan atas: pilih narator, volume bicara, volume efek, kecepatan, dan bisu. Volume efek dan bisu berlaku per perangkat. Narasi memakai satu jalur dan menunggu efek selesai, jadi suara tidak bertumpuk. Menu **Suara** (Pojok Suara) berisi huruf, fonik, suku kata, kata, angka, dan latihan berhitung tanpa nilai.

Hanya kalimat baru buatan admin yang belum direkam yang dibacakan sementara oleh suara perangkat; saring *Belum ada rekaman* di menu yang sama. Struktur berkas, cara mengganti, dan cara membuat ulang: [tools/audio/README.md](tools/audio/README.md). Uji: `npm run build && npm run test:audio`.

## Penilaian otomatis

Delapan kemampuan dinilai dari jawaban, bukan dari jumlah tantangan selesai: ketepatan percobaan pertama, percobaan ulang, dan pemakaian petunjuk. Server menghitung ulang semua jawaban. Tingkat: Belum berkembang, Mulai berkembang, Berkembang sesuai target, Mahir. "Mahir" juga menuntut keluasan, misalnya minimal 20 huruf berbeda. Tutor bisa menimpa penilaian. Hari baru terbuka bila cukup banyak tantangan selesai **dan** ketepatannya mencapai target; wilayah baru juga mensyaratkan kemampuan intinya tercapai. Batasnya bisa diubah di *Level & pengaturan*.

## Susunan kode

- `apps-script/`: server versi Google. `Materi.gs` dibuat otomatis dari `shared/`.
- `pages/`: halaman versi GitHub Pages. Setelah mengubah tampilan, jalankan `npm run build:gas`; `docs/config.js` tidak ditimpa.
- Uji versi Google memakai tiruan layanan Google: `npm run test:gas` dan `npm run test:gas:e2e`.
- `shared/`: kurikulum 32 hari, kosakata, teks. Dipakai server dan aplikasi.
- `server/`: Express + SQLite. `mastery.js` penilaian, `auth.js` hak akses, `reports.js` PDF/Excel, `routes/` per peran.
- `client/src/`: React. `learn/` mesin permainan dan mode mengajar, `student/`, `tutor/`, `parent/`, `admin/`.
- `client/src/gambar/`: tokoh, peti, bintang, dan medali Wahana Edukasi, dipotong dari lembar aset oleh `tools/gambar/potong.py`.
- `tests/`: `npm test` (API dan keamanan), `npm run test:e2e` (peramban; butuh Playwright).

## Keamanan

Kata sandi di-hash (scrypt), sesi memakai kuki httpOnly, penguncian setelah salah berulang, perlindungan CSRF, CSP, hak akses diperiksa di server pada setiap permintaan, foto hanya bisa dibuka oleh pihak yang berhak, dan perubahan admin tercatat. Anak tidak bisa belajar sebelum orang tua menyetujui. Tidak ada iklan, pelacak, atau obrolan untuk anak.
