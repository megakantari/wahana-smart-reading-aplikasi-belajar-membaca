"""Bunyi fonik murni A–Z (bukan nama huruf). Pakai: python3 tools/audio/buat_fonik.py client/public/audio MODEL_DIR
Bunyi letup (b c d g j k p t) dipotong dari awal kata yang diikuti jeda alami: be-tul, de-pan, ce-pat.
Bunyi tahan (m n s f v z) diambil dari akhir kata lalu dipanjangkan. Setiap berkas berisi bunyi itu dua kali."""
import sys, json; from suara import *
out, R = sys.argv[1], sys.argv[2]; tts, asr = mesin(R, 2), pendengar(R, 2); lap = []
AWAL = {'b':['Betul.','Betah.','Bekas.'], 'c':['Cepat.','Cekung.','Cetak.'], 'd':['Depan.','Dekat.','Detik.'], 'g':['Getah.','Getar.','Getas.'], 'j':['Jepit.','Jejak.','Jepang.'], 'k':['Kecil.','Ketam.','Kepada.','Ketika.','Kepiting.'], 'p':['Petir.','Pecah.','Pekan.','Petik.','Pepaya.'], 't':['Tepung.','Tetap.','Tekan.','Tepi.','Tekad.'], 'r':['Repot.','Retak.','Rekan.'], 'l':['Lepas.','Lekas.','Letak.'], 'w':['Wakil.','Watak.'], 'y':['Yakin.','Yakut.'], 'h':['Hebat.','Hapus.','Hakim.']}
AKHIR = {'m':['Malam.','Ayam.','Jam.'], 'n':['Ikan.','Bulan.','Awan.'], 's':['Emas.','Gelas.','Tas.'], 'f':['Huruf.','Aktif.','Maaf.']}
VOKAL = {'a':['A.','Aa.'], 'i':['I.','Ii.'], 'u':['U.','Uu.'], 'e':['E.','É.'], 'o':['O.','Oo.']}
H = int(.005 * SR)
def ciri(x):
    n = int(.02*SR); w = np.hanning(n); f = np.fft.rfftfreq(4096, 1/SR); o = []
    for i in range(0, len(x)-n, H):
        s_ = x[i:i+n]*w; P = np.abs(np.fft.rfft(s_, 4096))**2; t = P.sum()+1e-12; o.append((np.sqrt((s_**2).mean()), (P*f).sum()/t, P[f<900].sum()/t))
    return np.array(o)
def pulau(ok, celah=3):
    r = []; i = 0
    while i < len(ok):
        if ok[i]:
            j = i
            while j < len(ok) and ok[j:j+celah].any(): j += 1
            r.append((i, j)); i = j
        i += 1
    return r
def panjangkan(x, detik, k): d = len(x)/SR; return saring(x, f'rubberband=tempo={max(.12, d/detik):.3f}:transients=smooth') if detik > d*1.05 else x
def tepi(x, a=.008, b=.03): n, m = int(a*SR), int(b*SR); x = x.copy(); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
def calon(kata, v, st): x = ucap(tts, kata, v, .92, st); return x, nilai(kata, dengar(asr, x))
hasil = {}
for v in ('lala', 'bimo'):
    B = {}
    for l, ws in {**AWAL, 'e2':['Betul.']}.items():
        best = None
        for w in ws:
            for st in (14, 18):
                x, c = calon(w, v, st); F = ciri(x); P = pulau(F[:, 0] > .07*F[:, 0].max()); a, b = P[0]
                if l == 'e2': a += int((b-a)*.4)  # lewati letup b, sisakan vokal pepetnya
                d = (b-a)*.005; cocok = c - (0 if (.04 if l == 'e2' else .08) <= d <= .26 else .5) - abs(d-.16)
                if best is None or cocok > best[0]: best = (cocok, w, d, x[max(0, a*H-int(.004*SR)):b*H+int(.012*SR)])
        c, w, d, x = best; B[l] = tepi(panjangkan(tepi(x), .30 if l == 'e2' else max(.2, d*1.25), v)); lap.append((v, l, w, round(d, 3), round(c, 2)))
    for l, ws in AKHIR.items():
        best = None
        for w in ws:
            for st in (14, 18):
                x, c = calon(w, v, st); F = ciri(x); e = F[:, 0]/F[:, 0].max()
                ok = (F[:, 2] > .84) & (F[:, 1] < 650) & (e > .05) if l in 'mn' else (F[:, 1] > (3500 if l == 's' else 2200)) & (e > .015)
                P = pulau(ok, 2)
                if not P: continue
                a, b = P[-1]; d = (b-a)*.005
                if d < .05: continue
                cocok = c + min(d, .16)*4
                if best is None or cocok > best[0]: best = (cocok, w, d, x[a*H+int(.008*SR):b*H])
        c, w, d, x = best; x = x[:int(.16*SR)]; B[l] = tepi(panjangkan(tepi(x, .004, .01), .62, v), .05, .12); lap.append((v, l, w, round(d, 3), round(c, 2)))
    for l, ws in VOKAL.items():
        best = None
        for w in ws:
            for st in (12, 14, 18):
                x = ucap(tts, w, v, .75, st); g = norma(dengar(asr, x)); F = ciri(x); d = lama_suara(x); c = (1 if g.strip('h') == l else .4 if g[:1] == l else 0) - abs(d-.4)
                if best is None or c > best[0]: best = (c, g, d, x)
        c, w, d, x = best; B[l] = tepi(x[:int(.75*SR)], .008, .05); lap.append((v, l, 'dengar:'+w, round(d, 2), round(c, 2)))
    # z = desis s + getar pita suara; v dibaca f dan q dibaca k dalam bahasa Indonesia; x = k + s
    n = min(len(B['s']), len(B['m'])); lo = sosfilt(butter(4, 500, 'lp', fs=SR, output='sos'), B['m'][:n]); B['z'] = tepi(lo/np.abs(lo).max()*.7 + B['s'][:n]/np.abs(B['s']).max()*.32, .05, .1)
    B['v'], B['q'] = B['f'], B['k']; F = ciri(B['k']); m = int(.055*SR); B['x'] = np.concatenate([tepi(B['k'][:m]/np.abs(B['k'][:m]).max()*.6, .002, .02), tepi(B['s'][:int(.34*SR)]/np.abs(B['s']).max()*.5, .01, .1)])
    for l, x in B.items():
        x = x/np.abs(x).max()*.5; x = np.concatenate([x, np.zeros(int(.38*SR)), x]); simpan(poles(x), f'{out}/{v}/fonik/{l}.mp3')
    hasil[v] = B
for r in lap: print(*r)
F = lambda x: ciri(x)[2:-2]
for v, B in hasil.items(): print(v, {l: (round(len(B[l])/SR, 2), int(np.median(F(B[l])[:, 1])), round(float(np.median(F(B[l])[:, 2])), 2)) for l in 'abcdefghijklmnopqrstuvwxyz'})
