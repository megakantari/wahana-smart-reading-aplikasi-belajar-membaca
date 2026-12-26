"""Alat bersama: mesin suara, pendengar otomatis, dan pemolesan. Semuanya berjalan lokal, tanpa biaya dan tanpa mengirim data."""
import glob, os, re, subprocess, difflib, numpy as np, sherpa_onnx as s
from scipy.signal import butter, sosfilt
SR = 44100
# Tokoh: nomor suara, faktor nada, kecepatan dasar. Mengganti tokoh cukup di sini lalu buat ulang.
TOKOH = {'lala': (1, 1.0, .92), 'bimo': (5, 1.10, .92), 'wawa': (3, 1.36, .98)}
def mesin(R, th=1):
    d = glob.glob(R + '/sherpa-onnx-supertonic*')[0] + '/'
    return s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=s.OfflineTtsSupertonicModelConfig(duration_predictor=d+'duration_predictor.int8.onnx', text_encoder=d+'text_encoder.int8.onnx', vector_estimator=d+'vector_estimator.int8.onnx', vocoder=d+'vocoder.int8.onnx', tts_json=d+'tts.json', unicode_indexer=d+'unicode_indexer.bin', voice_style=d+'voice.bin'), num_threads=th)))
def pendengar(R, th=1):
    a = R + '/sherpa-onnx-whisper-small/'; return s.OfflineRecognizer.from_whisper(encoder=a+'small-encoder.int8.onnx', decoder=a+'small-decoder.int8.onnx', tokens=a+'small-tokens.txt', language='id', num_threads=th)
def ffmpeg(args, x=None):
    p = subprocess.run(['ffmpeg', '-loglevel', 'error', '-y'] + args, input=None if x is None else x.astype(np.float32).tobytes(), capture_output=True, check=True); return p.stdout
RAW = ['-f', 'f32le', '-ar', str(SR), '-ac', '1']
def saring(x, f, sr=SR): return np.frombuffer(ffmpeg(['-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af',f] + RAW + ['-'], x), np.float32).copy()
def pangkas(x, kiri=.03, kanan=.10, amb=.010):
    i = np.flatnonzero(np.abs(x) > amb); return x if not len(i) else x[max(0, i[0]-int(kiri*SR)): i[-1]+int(kanan*SR)]
def ucap(tts, teks, tokoh, cepat=1.0, langkah=14, tempo=1.0):
    sid, k, dasar = TOKOH[tokoh]; g = s.GenerationConfig(); g.sid = sid; g.speed = dasar * cepat / k; g.num_steps = langkah; g.extra = {'lang': 'id'}
    r = tts.generate(teks, g); x = np.array(r.samples, np.float32); f = []
    if tempo != 1: f.append(f'atempo={tempo}')
    return pangkas(saring(x, ','.join(['aresample=%d' % SR] + f), int(r.sample_rate * k)))
def dengar(asr, x):
    st = asr.create_stream(); st.accept_waveform(SR, np.concatenate([np.zeros(SR//3, np.float32), x, np.zeros(SR//2, np.float32)])); asr.decode_stream(st); return st.result.text.strip()
def poles(x, kepala=.04, ekor=.20):
    """Buang dengung rendah, samakan kerasnya, landaikan ujung, dan beri jeda agar awal dan akhir kata tidak terpotong."""
    x = sosfilt(butter(2, 75, 'hp', fs=SR, output='sos'), x); a = x[np.abs(x) > .02 * np.abs(x).max() / .5]; x = x * (.15 / (np.sqrt((a**2).mean()) + 1e-9)); x = np.tanh(x / .92) * .92; m = np.abs(x).max(); x = x * min(1, .92 / m)
    n = int(.012*SR); m = int(.03*SR); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return np.concatenate([np.zeros(int(kepala*SR)), x, np.zeros(int(ekor*SR))]).astype(np.float32)
def simpan(x, f): os.makedirs(os.path.dirname(f), exist_ok=True); ffmpeg(RAW + ['-i', '-', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', f], x)
SAT = ['nol','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas']
def bilang(n): return SAT[n] if n < 12 else SAT[n-10] + ' belas' if n < 20 else SAT[n//10] + ' puluh' + (' ' + SAT[n%10] if n % 10 else '') if n < 100 else 'seratus' if n == 100 else str(n)
def norma(t):
    t = re.sub(r'\d+', lambda m: ' ' + bilang(int(m[0])) + ' ', t.lower().replace('é', 'e')); t = re.sub(r'[^a-z]', '', t); t = t.replace('ch', 'c').replace('dj', 'j').replace('ie', 'ye'); return re.sub(r'(.)\1+', r'\1', t)
SAMA = {'be':'b','ce':'c','de':'d','ge':'g','ef':'f','pe':'p','te':'t','ki':'qi','fe':'v','eks':'x','we':'w','ha':'h','ka':'k','el':'l','em':'m','en':'n','er':'r','es':'s','je':'j','ye':'y','zet':'z'}
def nilai(teks, got):
    x, y = norma(teks), norma(got)
    if y and (x.rstrip('h') == y.rstrip('h') or SAMA.get(x) == y): return 1.0
    return difflib.SequenceMatcher(None, x, y).ratio()
def suku(t): return max(1, len(re.findall(r'ai\b|au\b|[aiueoé]', re.sub(r'[^a-z ]', '', t.lower()))))
def lama_suara(x):
    n = int(.02*SR); e = np.array([np.sqrt((x[i:i+n]**2).mean()) for i in range(0, len(x)-n, n)]); return (e > .06*e.max()).sum() * .02
def lama_bicara(x, jeda=.14):
    """Lama berbicara dari awal sampai akhir ucapan, tanpa jeda antarkalimat."""
    n = int(.01*SR); e = np.abs(x[:len(x)//n*n]).reshape(-1, n).max(1); i = np.flatnonzero(e > .03 * max(e.max(), .05))
    if not len(i): return .01
    d = np.diff(i); return (i[-1] - i[0] + 1 - d[d*.01 > jeda].sum()) * .01
# Laju paling cepat (suku kata per detik) yang nyaman untuk anak yang baru belajar membaca. Percakapan biasa sekitar 6.
def maks_laju(tokoh, grup): return 4.8 if tokoh == 'wawa' else 3.5 if grup in ('suku-kata', 'kata') else 3.8 if grup in ('angka', 'operasi') else 4.0 if grup in ('kalimat', 'cerita') else 4.4
def laju(teks, x): return suku(teks) / lama_bicara(x)
def lambatkan(x, teks, tokoh, grup):
    for _ in range(3):
        r = maks_laju(tokoh, grup) / laju(teks, x)
        if r >= .98: break
        x = saring(x, f'rubberband=tempo={max(.6, r):.3f}:window=short:formant=preserved')
    return x
