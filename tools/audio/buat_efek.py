"""Efek suara asli buatan sendiri (tanpa sampel pihak lain). Pakai: python3 tools/audio/buat_efek.py client/public/audio/efek"""
import sys, os, subprocess, numpy as np
SR = 44100; out = sys.argv[1]; os.makedirs(out, exist_ok=True); rng = np.random.default_rng(7)
N = {n:i for i, n in enumerate(['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'])}
hz = lambda s: 440 * 2 ** ((N[s[:-1]] + 12 * (int(s[-1]) + 1) - 69) / 12)
def nada(f, d, bagian, serang=.003):
    t = np.arange(int(d*SR)) / SR; x = sum(a * np.sin(2*np.pi*f*r*t) * np.exp(-t/q) for r, a, q in bagian if f*r < 16000); return x * np.minimum(1, t/serang) * np.minimum(1, (d - t) / .03)
kayu = lambda f, d=.7: nada(f, d, [(1, 1, .20), (3.93, .22, .05), (9.2, .06, .02)])
lonceng = lambda f, d=1.2: nada(f, d, [(1, 1, .38), (2.0, .35, .25), (3.01, .16, .16), (5.4, .07, .08)])
def terompet(f, d):
    t = np.arange(int(d*SR)) / SR; vib = 1 + .003*np.sin(2*np.pi*5.5*t) * np.minimum(1, t/.3); ph = 2*np.pi*np.cumsum(f*vib)/SR; return sum(np.sin(k*ph) * np.exp(-.42*(k-1)) for k in range(1, 9)) * np.minimum(1, t/.02) * np.minimum(1, (d-t)/.12) * .55
def kilau(d, a, b, n):
    x = np.zeros(int((d+.6)*SR))
    for i in range(n): taruh(x, lonceng(np.exp(np.log(a) + (np.log(b)-np.log(a))*(i/n) + rng.normal(0, .05)), .45) * (.10 + .08*rng.random()), i/n*d)
    return x
def taruh(x, y, t): i = int(t*SR); m = min(len(y), len(x)-i); x[i:i+m] += y[:m]
def rangkai(d, *isi):
    x = np.zeros(int(d*SR))
    for t, y, v in isi: taruh(x, y*v, t)
    return x
def ruang(x, basah=.18, d=.5):
    h = rng.normal(0, 1, int(d*SR)) * np.exp(-np.arange(int(d*SR))/SR/.13); h = np.convolve(h, np.ones(6)/6, 'same'); n = len(x) + len(h); y = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(h, n), n)[:len(x)]; return x + basah * y / (np.abs(y).max() + 1e-9) * np.abs(x).max()
def tepuk(d, n):
    x = np.zeros(int(d*SR))
    for _ in range(n):
        m = int(.035*SR); y = rng.normal(0, 1, m) * np.exp(-np.arange(m)/SR/.007); f = rng.uniform(900, 2200); y = y * np.sin(2*np.pi*f*np.arange(m)/SR + rng.random()*6); taruh(x, y * rng.uniform(.2, 1), rng.beta(1.3, 1.6) * (d-.05))
    return x
t = np.arange(int(.12*SR))/SR
EFEK = {
 'button-click': (rangkai(.12, (0, nada(1150, .06, [(1, 1, .010), (2.6, .4, .006)], .001), 1), (.004, nada(420, .08, [(1, .7, .016)], .001), 1)), .34),
 'pop': (np.sin(2*np.pi*np.cumsum(260 + 900*(t/.12)**.6)/SR) * np.exp(-t/.028) * np.minimum(1, t/.002) * np.minimum(1, (.12-t)/.02) + np.pad(rng.normal(0, .25, 260)*np.exp(-np.arange(260)/60), (0, len(t)-260)), .55),
 'ding': (ruang(lonceng(hz('E6'), 1.0)), .45),
 'correct-answer': (ruang(rangkai(.95, (0, kayu(hz('G5')), .8), (0, lonceng(hz('G5'), .5), .35), (.11, kayu(hz('C6')), .9), (.11, lonceng(hz('C6'), .8), .55), (.11, lonceng(hz('E6'), .8), .25))), .6),
 'try-again': (ruang(rangkai(.75, (0, nada(hz('E4'), .4, [(1, 1, .14), (2, .25, .08)], .012), .8), (.17, nada(hz('C4'), .55, [(1, 1, .18), (2, .25, .09)], .012), .9)), .10), .42),
 'star-reward': (ruang(rangkai(1.3, *[(i*.09, lonceng(hz(n), 1.0), .6) for i, n in enumerate(['C6','E6','G6'])], (.27, lonceng(hz('C7'), 1.0), .5), (.3, kilau(.5, 2500, 5200, 16), .9)), .22), .5),
 'level-up': (ruang(rangkai(2.0, *[(i*.10, terompet(hz(n), .16), .7) for i, n in enumerate(['C5','E5','G5'])], *[(.32, terompet(hz(n), 1.1), .42) for n in ['C5','E5','G5','C6']], (.32, kilau(.9, 1800, 5600, 26), 1.3)), .24), .6),
 'lesson-completed': (ruang(rangkai(2.5, *[(t0, terompet(hz(n), d), v) for t0, n, d, v in [(0,'G4',.13,.7),(.14,'G4',.13,.7),(.28,'G4',.13,.7),(.42,'C5',.36,.8),(.80,'A4',.2,.6),(1.02,'B4',.2,.6)]], *[(1.24, terompet(hz(n), .95), .4) for n in ['C5','E5','G5','C6']], *[(1.24+i*.07, lonceng(hz(n), .9), .3) for i, n in enumerate(['C6','E6','G6','C7'])], (.9, tepuk(1.5, 130), .55)), .2), .62),
 'achievement-unlocked': (ruang(rangkai(2.1, (0, kilau(.6, 900, 4200, 24), 1.5), *[(.55, lonceng(hz(n), 1.4), .42) for n in ['F5','A5','C6','F6']], *[(.85, lonceng(hz(n), 1.2), .42) for n in ['G5','B5','D6','G6']], (.85, kilau(.6, 2600, 6000, 14), .8)), .26), .58),
}
for n, (x, puncak) in EFEK.items():
    x = x / np.abs(x).max() * puncak; m = int(.02*SR); x[-m:] *= np.linspace(1, 0, m); subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-c:a','libmp3lame','-b:a','96k','-map_metadata','-1',f'{out}/{n}.mp3'], input=x.astype(np.float32).tobytes(), check=True); print(n, round(len(x)/SR, 2), 'dtk')
