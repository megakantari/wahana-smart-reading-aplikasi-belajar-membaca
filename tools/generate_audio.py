"""Membuat audio narator secara offline (Supertonic 3 via sherpa-onnx) dan memeriksanya dengan Whisper.
Pakai: node tools/list-audio.mjs > keys.json && python3 tools/generate_audio.py keys.json client/public/audio MODEL_DIR WORKER JUMLAH_WORKER
MODEL_DIR berisi hasil ekstrak sherpa-onnx-supertonic-3-tts-int8-2026-05-11 dan sherpa-onnx-whisper-small."""
import sys, json, glob, re, subprocess, os, difflib
import numpy as np, sherpa_onnx as s
keys, out, R, w, n = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
# speaker, faktor resample (nada + formant naik, tanpa artefak), kecepatan
VOICE = {'lala': (1, 1.05, .9), 'bimo': (3, 1.13, .9)}
d = glob.glob(R + '/sherpa-onnx-supertonic*')[0] + '/'; a = R + '/sherpa-onnx-whisper-small/'
tts = s.OfflineTts(s.OfflineTtsConfig(model=s.OfflineTtsModelConfig(supertonic=s.OfflineTtsSupertonicModelConfig(duration_predictor=d+'duration_predictor.int8.onnx', text_encoder=d+'text_encoder.int8.onnx', vector_estimator=d+'vector_estimator.int8.onnx', vocoder=d+'vocoder.int8.onnx', tts_json=d+'tts.json', unicode_indexer=d+'unicode_indexer.bin', voice_style=d+'voice.bin'), num_threads=1)))
asr = s.OfflineRecognizer.from_whisper(encoder=a+'small-encoder.int8.onnx', decoder=a+'small-decoder.int8.onnx', tokens=a+'small-tokens.txt', language='id', num_threads=1)
def gen(text, sid, sp, steps):
    g = s.GenerationConfig(); g.sid = sid; g.speed = sp; g.num_steps = steps; g.extra = {'lang': 'id'}
    r = tts.generate(text, g); return np.array(r.samples, np.float32), r.sample_rate
def hear(x, sr):
    st = asr.create_stream(); st.accept_waveform(int(sr), np.concatenate([np.zeros(sr//3, np.float32), x, np.zeros(sr//2, np.float32)])); asr.decode_stream(st); return st.result.text
def trim(x, sr):
    e = np.abs(x) > .012; i = np.flatnonzero(e)
    if not len(i): return x
    return x[max(0, i[0]-int(.05*sr)): i[-1]+int(.12*sr)]
norm = lambda t: re.sub(r'(.)\1+', r'\1', re.sub(r'[^a-z]', '', t.lower().replace('é', 'e')))
SAME = {'be':'b','ce':'c','de':'d','ge':'g','ef':'f','pe':'p','te':'t','ki':'qi','fe':'v','eks':'x','we':'w','ha':'h','ka':'k','el':'l','em':'m','en':'n','er':'r','es':'s','je':'j','ye':'y','zet':'z'}
def score(txt, got):
    x, y = norm(txt), norm(got)
    if y and (SAME.get(x) == y or (len(x) <= 3 and y == x + 'h')): return 1.0
    return difflib.SequenceMatcher(None, x, y).ratio()
rep = []
for it in keys[w::n]:
    kind = it['key'].split(':')[0]; t = it['text']; short = kind in ('nama', 'suku', 'kata')
    alts = [t, t[:-1] + '!', t[:-1].lower(), t, t[:-1] + ','] if short else [t, t, t]
    for v, (sid, k, sp) in VOICE.items():
        f = f'{out}/{v}/{it["file"]}.mp3'
        if os.path.exists(f): continue
        best = None
        for j, tx in enumerate(alts):
            slow = .82 if short else (.8 if kind in ('huruf','bunyi') else 1)
            x, sr = gen(tx, sid, sp * slow / k * [1, .95, .9, 1.05, .85][j], [10, 12, 14, 16, 12][j])
            x = trim(x, sr); r2 = int(sr * k); g = hear(x, r2); c = score(t, g)
            if best is None or c > best[0]: best = (c, g, x, r2)
            if c >= (.99 if short else .9): break
        c, g, x, r2 = best
        rms = np.sqrt((x[np.abs(x) > .02]**2).mean()); x = x * min(.16 / rms, .97 / np.abs(x).max())
        subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(r2),'-ac','1','-i','-','-ar','32000','-b:a','56k',f], input=x.astype(np.float32).tobytes(), check=True)
        rep.append({'key': it['key'], 'voice': v, 'text': t, 'heard': g.strip(), 'score': round(c, 2)})
        json.dump(rep, open(f'{sys.argv[1]}.rep{w}', 'w'))
