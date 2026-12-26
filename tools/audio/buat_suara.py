"""Membuat ucapan narator dan maskot, lalu memilih percobaan terbaik lewat pendengar otomatis (Whisper).
Pakai: node tools/audio/daftar.mjs > daftar.json && python3 tools/audio/buat_suara.py daftar.json client/public/audio MODEL_DIR NOMOR JUMLAH
Berkas yang sudah ada dilewati; hapus berkasnya untuk membuat ulang."""
import sys, json, os; from suara import *
daftar, out, R, w, n = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
kerja = [(v, it) for it in daftar for v in it['voices'] if not it['key'].startswith('fonik:')][w::n]; tts, asr, rep = mesin(R), pendengar(R), []
for v, it in kerja:
    f = f"{out}/{v}/{it['file']}.mp3"
    if os.path.exists(f): continue
    t, jenis = it['text'], it['key'].split(':')[0]; pendek = jenis in ('nama', 'suku', 'kata', 'angka', 'hitung') and len(t) < 20; deret = jenis in ('huruf', 'bunyi')
    coba = [(t, 1, 14), (t[:-1] + '!', .97, 14), (t, .92, 18), (t[:-1].lower(), 1.04, 12), (t[:-1].lower() + '.', .95, 16), (t, 1.08, 12)] if pendek else [(t, .86 if deret else 1, 14), (t, .82 if deret else .95, 18), (t, .92, 12), (t, 1.03, 16)]
    tempo = .88 if (pendek or deret) and v != 'wawa' else 1; grup = it['group']; kalimat = ' ' in t and not deret; best = None
    for tx, sp, st in coba:
        x = ucap(tts, tx, v, sp, st, tempo); r = maks_laju(v, grup) / laju(t, x)
        if kalimat and r < .97: x = ucap(tts, tx, v, sp * max(.68, r), st, tempo)  # berbicara lebih pelan, bukan sekadar ditarik
        if not deret: x = lambatkan(x, t, v, grup)
        g = dengar(asr, x); c = nilai(t, g); lama = lama_bicara(x)
        if pendek and lama > .6 + .5 * suku(t): c -= .3  # terulang atau terseret
        if best is None or c > best[0]: best = (c, g, x)
        if c >= (.99 if pendek else .93): break
    c, g, x = best; simpan(poles(x), f); rep.append({'key':it['key'], 'voice':v, 'text':t, 'heard':g, 'score':round(c, 2)}); json.dump(rep, open(f'{sys.argv[1]}.hasil{w}', 'w'), ensure_ascii=False)
print('selesai', w, len(rep))
