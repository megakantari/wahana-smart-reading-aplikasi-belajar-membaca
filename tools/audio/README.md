# Audio Wahana Smart Reading

Semua suara berupa berkas MP3 di `client/public/audio/`. Aplikasi tidak memakai suara peramban untuk huruf, fonik, suku kata, kata, angka, dan cerita.

```
audio/
  lala/  bimo/          narator (anak memilih salah satu)
    huruf/              nama-a.mp3 (nama huruf), contoh-a.mp3 (huruf + contoh kata)
    fonik/              a.mp3 … z.mp3 bunyi huruf, e2.mp3 = e pada "emas", deret-b.mp3 = ba bi bu be bo
    suku-kata/          ba.mp3, nya.mp3 …
    kata/  kalimat/  cerita/
    angka/              0.mp3 … 100.mp3
    operasi/            tambah.mp3, sama-dengan.mp3 …
    instruksi/          perintah belajar
  wawa/                 maskot lebah
    umpan-balik/        benar-1…8, salah-1…3, petunjuk, jawaban, halo
    penghargaan/        selesai, hari, naik-level, lencana, bintang, teman, tamat
  efek/                 button-click, pop, ding, star-reward, correct-answer, try-again, level-up, lesson-completed, achievement-unlocked
  daftar.json           versi setiap berkas, dibuat otomatis
```

## Mengganti satu suara

Timpa berkasnya dengan nama yang sama, lalu `npm run audio` (memeriksa kelengkapan dan memperbarui `daftar.json`) dan `npm run build:gas`. Perangkat anak mengambil versi baru dengan sendirinya. Tanpa menyentuh berkas: admin → *Audio & gambar* → rekam atau unggah.

## Membuat ulang

Teks dan nama berkas berasal dari `shared/keys.js`, `shared/texts.js`, dan kurikulum. Kebutuhan: ffmpeg, Python dengan `sherpa-onnx numpy scipy`, serta model Supertonic 3 dan Whisper small untuk sherpa-onnx dalam satu folder.

1. `node tools/audio/daftar.mjs > daftar.json`
2. `python3 tools/audio/buat_suara.py daftar.json client/public/audio MODEL 0 1` (dua angka terakhir untuk membagi kerja; berkas yang sudah ada dilewati)
3. `python3 tools/audio/buat_fonik.py client/public/audio MODEL` lalu `python3 tools/audio/buat_efek.py client/public/audio/efek`
4. `python3 tools/audio/periksa.py daftar.json client/public/audio` lalu `npm run audio`

Suara tokoh sintetis; setiap ucapan diperiksa dengan pengenal suara otomatis. Bunyi fonik dipotong dari ucapan kata utuh, bukan nama huruf. Dengarkan sendiri sebelum dipakai mengajar, terutama fonik. Efek suara dibuat dari nol oleh `buat_efek.py`, tanpa sampel pihak lain. Bobot Supertonic punya lisensi sendiri; periksa sebelum penggunaan komersial.
