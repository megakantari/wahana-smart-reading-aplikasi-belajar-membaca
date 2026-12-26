"""Memotong lembar aset Wahana Edukasi menjadi gambar terpisah, dipertajam 2x dengan Real-ESRGAN (lisensi BSD-3).
Pakai: python3 potong.py lembar.png realesr-animevideov3.pth client/src/gambar   (butuh numpy scipy pillow onnx onnxruntime)"""
import sys, os, zipfile, pickle, collections, numpy as np, onnx, onnxruntime as ort; from onnx import helper as h, numpy_helper as nh; from PIL import Image; from scipy import ndimage as nd
src, pth, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True)
def bobot(f):
    z = zipfile.ZipFile(f); akar = z.namelist()[0].split('/')[0]
    class U(pickle.Unpickler):  # hanya menerima tensor, tidak menjalankan kode lain
        def persistent_load(s, p): return np.frombuffer(z.read(f'{akar}/data/{p[2]}'), {'FloatStorage':np.float32, 'HalfStorage':np.float16}[p[1]])
        def find_class(s, m, n):
            if n == '_rebuild_tensor_v2': return lambda st, o, sz, sr, *a: st[o:o+int(np.prod(sz))].reshape(sz).astype(np.float32)
            if n in ('FloatStorage', 'HalfStorage'): return n
            if n == 'OrderedDict': return collections.OrderedDict
            raise pickle.UnpicklingError(m + '.' + n)
    d = U(z.open(akar + '/data.pkl')).load(); return d.get('params', d)
def model(w):
    n, init, x = [], [nh.from_array(np.array([1, 1, 4, 4], np.float32), 'sk')], 'x'
    for i in range(1 + max(int(k.split('.')[1]) for k in w)):
        W = w[f'body.{i}.weight']; init.append(nh.from_array(W if W.ndim == 4 else W.reshape(-1, 1, 1), f'w{i}'))
        if W.ndim == 4: init.append(nh.from_array(w[f'body.{i}.bias'], f'b{i}')); n.append(h.make_node('Conv', [x, f'w{i}', f'b{i}'], [f'y{i}'], pads=[1]*4))
        else: n.append(h.make_node('PRelu', [x, f'w{i}'], [f'y{i}']))
        x = f'y{i}'
    n += [h.make_node('DepthToSpace', [x], ['p'], blocksize=4, mode='CRD'), h.make_node('Resize', ['x', '', 'sk'], ['r'], mode='nearest', coordinate_transformation_mode='asymmetric', nearest_mode='floor'), h.make_node('Add', ['p', 'r'], ['o'])]
    T = lambda s: h.make_tensor_value_info(s, 1, [1, 3, None, None]); m = h.make_model(h.make_graph(n, 'g', [T('x')], [T('o')], init), opset_imports=[h.make_opsetid('', 17)], ir_version=8); return ort.InferenceSession(m.SerializeToString())
S = model(bobot(pth)); besar = lambda a: S.run(None, {'x':a.transpose(2, 0, 1)[None].astype(np.float32)})[0][0].transpose(1, 2, 0).clip(0, 1)
im = np.array(Image.open(src).convert('RGBA')).astype(np.float32) / 255; A = np.clip((im[..., 3] - .35) / .55, 0, 1)
# nama: kotak pada lembar. SATU: simpan potongan terbesar saja
P = {'logo':(10,8,348,358), 'wawa_sekolah':(324,8,518,308), 'wawa_lompat':(520,4,726,312), 'wawa_baca':(706,32,908,322), 'wawa_hebat':(916,20,1146,322), 'bimo':(1128,10,1320,340), 'lala':(1316,22,1530,342),
 'wawa_senang':(4,366,156,521), 'wawa_takjub':(156,358,294,521), 'wawa_kedip':(298,346,446,521), 'wawa_sayang':(470,342,611,521), 'wawa_pintar':(610,342,738,521), 'wawa_tidur':(758,354,922,521), 'bimo_senang':(938,354,1080,521), 'bimo_semangat':(1110,354,1284,521), 'lala_pikir':(1290,356,1474,521),
 'peti':(608,534,798,742), 'bintang':(808,538,920,648), 'perisai':(934,538,1030,652), 'mahkota':(1042,538,1135,628), 'medali':(1146,542,1238,655), 'papan_belajar':(6,742,419,1006), 'pulau':(422,748,793,1005), 'petunjuk_arah':(1312,748,1532,1006), 'hadiah':(468,658,534,731)}
SATU = set(P) - {'wawa_tidur', 'papan_belajar', 'pulau'}
for n, (x0, y0, x1, y1) in P.items():
    g = im[y0:y1, x0:x1].copy(); a = A[y0:y1, x0:x1].copy()
    if n == 'lala_pikir':  # buang lingkaran dan tanda tanya yang menempel
        yy, xx = np.mgrid[y0:y1, x0:x1]; a[((xx-1494)**2 + (yy-397)**2 < 45**2) & (g[..., :3].mean(2) > .45)] = 0
    l, k = nd.label(a > .3); u = nd.sum(a, l, range(1, k+1)); jaga = [np.argmax(u)+1] if n in SATU else [i+1 for i in range(k) if u[i] > 60]
    m = nd.binary_dilation(np.isin(l, jaga), iterations=2); a = a * m
    rgb = g[..., :3]; idx = nd.distance_transform_edt(a < .9, return_indices=True)[1]; rgb = rgb[idx[0], idx[1]]  # warna tepi diteruskan ke luar agar tidak ada pinggiran
    rgb = np.pad(rgb, ((6, 6), (6, 6), (0, 0)), 'edge'); a = np.pad(a, 6); R = besar(rgb); B = besar(np.repeat(a[..., None], 3, 2)).mean(2)
    I = Image.fromarray((np.dstack([R, B])*255).round().astype(np.uint8), 'RGBA'); I = I.crop(I.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()); I = I.resize((round(I.width*.6), round(I.height*.6)), Image.LANCZOS)
    I.save(f'{out}/{n}.webp', quality=84, method=6, alpha_quality=90); print(n, I.size, os.path.getsize(f'{out}/{n}.webp')//1024, 'KB')
