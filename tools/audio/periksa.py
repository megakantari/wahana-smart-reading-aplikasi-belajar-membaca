"""Pemeriksaan mutu setiap berkas: terpotong, terlalu cepat, pecah, terlalu pelan. Pakai: python3 tools/audio/periksa.py daftar.json client/public/audio"""
import sys, json, os; from concurrent.futures import ThreadPoolExecutor; from suara import *
daftar, D = json.load(open(sys.argv[1])), sys.argv[2]
def cek(a):
    v, it = a; f = f"{D}/{v}/{it['file']}.mp3"
    if not os.path.exists(f): return ('HILANG', f, '')
    x = np.frombuffer(ffmpeg(['-i', f] + RAW + ['-']), np.float32); p = np.abs(x).max(); m = int(.03*SR); r = []
    if np.abs(x[-m:]).max() > .02: r.append('akhir terpotong')
    if np.abs(x[:int(.01*SR)]).max() > .05: r.append('awal terpotong')
    if p > .99: r.append('pecah')
    k = x[np.abs(x) > .02]; db = 20*np.log10(np.sqrt((k**2).mean())) if len(k) else -99
    if db < -23 or db > -11: r.append(f'keras {db:.0f} dB')
    lj = laju(it['text'], x) if it['group'] not in ('fonik', 'huruf') else 0
    if lj > maks_laju(v, it['group']) * 1.12: r.append(f'cepat {lj:.1f} suku/dtk')
    return (', '.join(r), f, round(len(x)/SR, 2), lj)
h = list(ThreadPoolExecutor(4).map(cek, [(v, it) for it in daftar for v in it['voices']])); b = [x for x in h if x[0]]; print(len(h), 'berkas diperiksa,', len(b), 'bermasalah')
for x in b[:60]: print(*x[:3])
print('total', round(sum(x[2] for x in h if x[2])/60, 1), 'menit, rata-rata', round(float(np.mean([x[3] for x in h if len(x) > 3 and x[3]])), 1), 'suku kata per detik')
