// Buku Belajar (membaca langsung tanpa mengeja) dan Kelas Klasik. Terpisah dari program 32 hari, jadi kunci soal program tidak berubah.
import { VOCAB, VOWELS } from './vocab.js';
const baca = s => Object.fromEntries(s.trim().split(/\s+/).map(w => [w.replace(/-/g, ''), w.split('-')]));
// Kata nyata yang dipakai di buku, sudah dipisah per suku kata.
const TERBUKA = baca(`a-da a-pa a-sa ba-ca ba-ja ba-ra ba-ta ba-wa ba-ha-ya ca-ra ca-ha-ya da-da da-na da-ra ga-da ga-ya ja-ga ja-sa ka-ca ka-la ka-ta ka-ya la-ma ma-ma ma-na ma-sa ma-ta na-da na-ma pa-ha pa-pa pa-ra ra-ja ra-sa ra-ya sa-ma sa-na sa-ya ta-wa a-ca-ra
i-ni i-ga i-ri a-pi bi-sa bi-ji ba-gi ba-yi ca-ri ci-ri da-hi da-ri di-a di-ri gi-gi ga-li ha-ri hi-ba ja-di ja-ri ji-ka ka-ki ka-ji ka-mi ki-ri ki-ta ki-ra la-gi la-ri li-ma ma-ti mi-ni na-si ni-la pa-di pa-gi pi-pi pi-ta ra-pi sa-pi si-ni si-a-pa ta-di ta-li ti-ga ti-ba wa-ni-ta
i-bu u-bi u-ji a-bu a-du a-ku ba-hu ba-ju ba-tu bi-ru bu-ku bu-mi bu-ta cu-ci cu-ka cu-ti lu-cu da-du du-a du-ri du-ka gu-ci gu-la gu-ru la-gu ra-gu su-hu ta-hu ju-ga ju-ta ka-ku ka-mu ka-yu ku-da ku-ku sa-ku si-ku su-ka la-bu lu-ka lu-pa pa-lu pi-lu ma-du ma-lu mu-ka mu-da ta-mu pa-ku ru-pa pu-sa-ka ra-tu ru-sa ri-bu ru-gi sa-pu sa-tu su-su tu-a tu-li wa-ju u-sa-ha u-ta-ra`);
const TERTUTUP = { h:'su-dah ba-wah sa-wah ta-nah da-rah mu-dah pi-sah pu-tih ka-sih tu-juh ja-tuh ru-mah', l:'a-wal ka-pal ma-hal ha-fal am-bil ha-sil ba-kul pu-kul ju-al', m:'a-yam ma-lam da-lam hi-tam si-ram ki-rim mi-num mu-sim ja-rum ha-rum', n:'i-kan ma-kan bu-lan hu-jan ja-lan a-wan ta-man ra-jin li-lin ka-in ta-hun su-sun da-un', r:'pa-sar ka-bar u-lar la-par si-nar ba-yar a-ir ti-dur ka-sur su-mur ja-mur', s:'a-las pa-nas na-nas ga-ris ba-ris ma-nis tu-lis ha-bis ti-kus ba-gus ha-rus lu-lus', t:'ra-pat si-kat su-rat ku-at ca-tat li-hat li-pat sa-kit ja-hit ku-lit la-ut ra-but', k:'a-nak ka-kak ma-sak ka-tak a-dik ba-ik na-ik ta-rik du-duk ma-suk ba-tuk', p:'a-tap a-sap si-ap u-cap sa-yap hi-dup cu-kup tu-tup ti-up', 'b, d':'ja-wab a-bad a-had wa-jib na-sib mu-rid' };
const EO = baca(`be-ca be-li be-ri be-sar be-bek bo-la bo-ne-ka ce-pat ce-ri-ta co-ba de-sa de-wa do-a ge-las go-sok ge-li he-bat he-wan ho-bi ho-tel je-ruk je-la-ta jo-get ke-ju ke-cil ke-re-ta ko-pi ko-ta ko-ki ko-lam le-bah le-bar le-le le-ma-ri lo-gam lo-bi me-ja me-rah me-lon mo-bil mo-tor ne-nek ne-ga-ra no-mor no-na pe-ta pe-rut pe-ri po-hon po-la po-li-si re-bus ro-da ro-ti ro-bot ra-di-o se-pa-tu se-mut se-ko-lah so-re so-fa so-pan te-bu te-lur te-man to-ko to-pi to-mat e-mas e-kor e-nam o-bat o-tak fo-to yo-yo`); delete EO.jelata;
const GABUNG = { 'nga ngi ngu':'bu-nga ja-ngan ta-ngan ha-ngat de-ngar si-nga la-ngit di-ngin ngi-lu ba-ngun', '-ang':'pi-sang te-rang da-tang ka-cang u-dang u-lang si-ang ba-wang', '-ing, -eng':'ku-cing kan-cing gun-ting pi-ring go-reng ka-leng', '-ung, -ong':'bu-rung gu-nung ja-gung pa-yung ka-rung to-long ko-song', 'nya nyi':'nya-la nya-man nya-muk ha-nya pu-nya nya-nyi su-nyi mi-nyak ba-nyak', 'nyu nyo':'pe-nyu se-nyum ku-nyit mo-nyet pe-nyok', 'ai':'pan-tai ra-mai da-mai san-tai pan-dai su-ngai se-le-sai', 'au':'pu-lau hi-jau pi-sau da-nau ka-lau ker-bau', 'sy, kh':'syu-kur sya-rat i-sya-rat khu-sus a-khir kha-wa-tir', 'm + b, p':'am-bil lam-pu tem-pat jem-pol gam-bar lem-but sam-pah', 'n + d, t':'pin-tu ban-tal sen-dok han-duk ban-tu tan-da jen-de-la bin-tang', 'r di tengah':'kur-si kar-tu ker-tas war-na ber-sih ter-bang', 'huruf rangkap':'co-klat plas-tik dra-ma pra-mu-ka gra-tis sta-si-un pro-gram' };
delete TERBUKA.waju; delete TERBUKA.ragu; delete TERBUKA.hiba; const T2 = Object.fromEntries(Object.entries(TERTUTUP).map(([k, v]) => [k, baca(v)])), G2 = Object.fromEntries(Object.entries(GABUNG).map(([k, v]) => [k, baca(v)])); delete G2['nyu nyo'].penyok;
export const KATA_BUKU = { ...VOCAB, ...TERBUKA, ...Object.assign({}, ...Object.values(T2)), ...EO, ...Object.assign({}, ...Object.values(G2)) };

/* Satu isi halaman: { s:[suku…], b:[nomor suku yang ditekankan], k:'kata:…' | null }. Tanpa k, suku kata dibunyikan bersambung. */
const HINDARI = /babi|tai|tahi|tete|titi|puki|kaka|coli|cocoli|memek|pepe|kimak|bego|dodo|bebe/;
const isi = (s, b, kata) => ({ s, b, k:kata ? 'kata:' + s.join('') : null }), kata = (w, cocok) => { const s = KATA_BUKU[w]; return isi(s, s.map((x, i) => cocok(x, i, s) ? i : -1).filter(i => i >= 0), true); };
const suaraIsi = x => x.k ? [x.k] : x.s.map(y => 'suku:' + y);
export const suaraDari = suaraIsi;
const KONS = [...'bcdghjklmnprstwy'];
function bukuVokal(v, lama) {
  const kenal = new Set(lama), hal = [], tambah = (judul, baru) => {
    const dulu = [...kenal], acuan = dulu.length ? [dulu.at(-1), dulu.at(-2) || dulu[0], dulu[0]] : [], gab = []; baru.forEach(s => { kenal.add(s); gab.push(isi([s], [0])); }); const S = baru.at(-1);
    [...(dulu.length ? [] : [[v, S]]), [S, S], ...acuan.flatMap(d => [[S, d], [d, S]])].forEach(p => { if (!(p[1] === v && p[0].length > 1) && !HINDARI.test(p.join('')) && !KATA_BUKU[p.join('')] && gab.length < baru.length + 5) gab.push(isi(p, p.map((x, i) => x === S ? i : -1).filter(i => i >= 0))); });
    const nyata = Object.keys(TERBUKA).filter(w => TERBUKA[w].some(x => baru.includes(x)) && TERBUKA[w].every(x => kenal.has(x))).slice(0, 12 - gab.length).map(w => kata(w, x => baru.includes(x))); hal.push({ judul, isi:[...gab, ...nyata] });
  };
  tambah(v === 'a' ? 'a ba' : `${v} b${v}`, [v, 'b' + v]); KONS.slice(1).filter(c => c + v !== 'yi').forEach(c => tambah(c + v, [c + v])); return [hal, [...kenal]];
}
const potong = (a, n) => Array.from({ length:Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n)), ulangan = (judul, kt, n = 9) => potong(kt, n).filter(x => x.length > 3).map((x, i) => ({ judul:judul + (i ? ' ' + (i + 1) : ''), isi:x.map(w => kata(w, (_, i) => i % 2 === 0)) }));
const [b1, k1] = bukuVokal('a', []), [b2, k2] = bukuVokal('i', k1), [b3] = bukuVokal('u', k2), punya = (v, tolak) => Object.keys(TERBUKA).filter(w => w.length > 3 && w.includes(v) && !tolak.test(w));
const b4 = Object.entries(T2).map(([h, W]) => ({ judul:'akhiran ' + h, isi:Object.keys(W).slice(0, 6).flatMap((w, i, L) => { const s = W[w], z = s.at(-1); return [...(L.slice(0, i).some(x => W[x].at(-1) === z) ? [] : [isi([z], [0])]), kata(w, (_, i, a) => i === a.length - 1)]; }) }));
const b5 = potong([...'bcdghjklmnprst'], 1).map(([c]) => ({ judul:`${c}e ${c}o`, isi:[isi([c + 'e'], [0]), isi([c + 'o'], [0]), ...Object.keys(EO).filter(w => EO[w].some(x => x.startsWith(c + 'e') || x.startsWith(c + 'o'))).slice(0, 7).map(w => kata(w, x => x.startsWith(c + 'e') || x.startsWith(c + 'o')))] }));
b5.push({ judul:'e o di awal', isi:['emas', 'ekor', 'enam', 'ember', 'obat', 'otak', 'ombak', 'foto', 'yoyo'].map(w => kata(w, x => /^[eo]|o$/.test(x))) });
const POLA = { 'nga ngi ngu':/^ng/, 'nya nyi':/^ny/, 'nyu nyo':/^ny/, 'sy, kh':/^(sy|kh)/, 'ai':/ai$/, 'au':/au$/, 'huruf rangkap':/^(kl|pl|dr|pr|gr|st)/ }, b6 = Object.entries(G2).map(([j, W]) => ({ judul:j, isi:Object.keys(W).map(w => kata(w, (x, i, s) => POLA[j] ? POLA[j].test(x) : /^-/.test(j) ? i === s.length - 1 : i < s.length - 1 && /[mnr]$/.test(x))) }));
export const BUKU_BELAJAR = [
  { id:'b1', judul:'Bunyi A', ket:'Huruf bertemu bunyi a', w:'#e8453c', muka:['a', 'ba', 'baca'], hal:[...b1, ...ulangan('ayo baca', punya('a', /[iu]/))] },
  { id:'b2', judul:'Bunyi I', ket:'Huruf bertemu bunyi i', w:'#f08a12', muka:['i', 'bi', 'gigi'], hal:[...b2, ...ulangan('ayo baca', punya('i', /u/))] },
  { id:'b3', judul:'Bunyi U', ket:'Huruf bertemu bunyi u', w:'#3f9d3a', muka:['u', 'bu', 'buku'], hal:[...b3, ...ulangan('ayo baca', punya('u', /x/))] },
  { id:'b4', judul:'Akhiran Kata', ket:'Suku kata yang ditutup konsonan', w:'#1f83cf', muka:['ma', 'lam', 'malam'], hal:[...b4, ...ulangan('ayo baca', Object.values(T2).flatMap(w => Object.keys(w).slice(6)))] },
  { id:'b5', judul:'Bunyi E dan O', ket:'Kata dengan bunyi e dan o', w:'#7a52c7', muka:['be', 'bo', 'bola'], hal:[...b5, ...ulangan('ayo baca', Object.keys(EO).filter(w => EO[w].length > 2))] },
  { id:'b6', judul:'Bunyi Gabung', ket:'ng, ny, ai, au, dan huruf rangkap', w:'#cf3fa0', muka:['nga', 'nya', 'bunga'], hal:b6 },
];
// Gambar baru untuk Kelas Klasik: [kunci gambar, kata]. Kata bergaris bawah di gambar (misalnya warna_merah) hanya dipakai di sini.
const g = (l, awal = '') => l.split(' ').map(w => ({ gambar:awal + w, kata:w }));
export const SUKU_TEMA = baca('se-mang-ka ang-gur mang-ga pe-pa-ya stro-be-ri me-lon me-rah ku-ning hi-jau bi-ru o-ra-nye u-ngu hi-tam pu-tih co-klat a-bu-a-bu ka-kek ne-nek ka-kak a-dik'); SUKU_TEMA['abu-abu'] = ['a', 'bu', '-a', 'bu']; delete SUKU_TEMA.abuabu;
const RAPI = Object.keys(KATA_BUKU).filter(w => !/[xqv]/.test(w)), dua = RAPI.filter(w => KATA_BUKU[w].length === 2 && w.length === 4 && KATA_BUKU[w].every(s => s.length === 2)), tiga = RAPI.filter(w => KATA_BUKU[w].length === 3), sukuK = [...'bcdfghjklmnprstwyz'], kt = W => potong(W, 9).map(x => ({ isi:x.map(w => ({ s:KATA_BUKU[w], k:'kata:' + w })) }));
const hurufK = l => ({ s:[l], k:'nama:' + l, k2:'fonik:' + l });
export const KELAS = [
  { id:'k-huruf', judul:'Semua Huruf', w:'#f5a623', ikon:['a', 'b', 'c'], hal:potong([...'abcdefghijklmnopqrstuvwxyz'], 9).map(x => ({ isi:x.map(l => ({ s:[l.toUpperCase(), l], k:'nama:' + l })) })) },
  { id:'k-vokal', judul:'Huruf Vokal', w:'#4caf3d', ikon:['a', 'i', 'u'], hal:[{ isi:VOWELS.map(hurufK) }, { isi:[['api', 'a'], ['ikan', 'i'], ['ular', 'u'], ['ember', 'e'], ['ombak', 'o'], ['ayam', 'a']].map(([w]) => ({ gambar:w, kata:w, s:VOCAB[w], k:'kata:' + w })) }] },
  { id:'k-konsonan', judul:'Huruf Konsonan', w:'#2b78e4', ikon:['b', 'c', 'd'], hal:potong([...'bcdfghjklmnpqrstvwxyz'], 7).map(x => ({ isi:x.map(hurufK) })) },
  { id:'k-satu', judul:'Satu Suku Kata', w:'#e2a800', ikon:['ba', 'bi'], hal:potong(sukuK, 3).map(x => ({ lima:1, isi:x.flatMap(c => VOWELS.map(v => ({ s:[c + v], k:'suku:' + c + v }))) })) },
  { id:'k-dua', judul:'Dua Suku Kata', w:'#ef6aa8', ikon:['bo', 'la'], hal:kt(dua).slice(0, 10) },
  { id:'k-tiga', judul:'Tiga Suku Kata', w:'#8f5bd6', ikon:['ke', 'la', 'pa'], hal:kt(tiga) },
  { id:'k-ngny', judul:'Baca NG dan NY', w:'#ee4f45', ikon:['ng', 'ny'], hal:kt([...new Set(['nga ngi ngu', '-ang', '-ing, -eng', '-ung, -ong', 'nya nyi', 'nyu nyo'].flatMap(j => Object.keys(G2[j])))]) },
  { id:'k-akhir', judul:'Akhiran Konsonan', w:'#d9367e', ikon:['mu', 'rid'], hal:kt(Object.values(T2).flatMap(w => Object.keys(w))) },
  { id:'k-buah', judul:'Nama Buah', w:'#6bb52c', ikon:'semangka', hal:potong(g('apel jeruk pisang nanas semangka anggur mangga pepaya melon stroberi kelapa'), 6) },
  { id:'k-hewan', judul:'Nama Hewan', w:'#20b5c4', ikon:'sapi', hal:potong(g('sapi ayam kucing bebek kuda ikan burung kelinci katak monyet gajah harimau zebra rusa ular semut lebah cicak'), 6) },
  { id:'k-warna', judul:'Membaca Warna', w:'#2fa84f', ikon:'warna_merah', hal:potong(g('merah kuning hijau biru oranye ungu hitam putih coklat abu-abu', 'warna_'), 6) },
  { id:'k-keluarga', judul:'Nama Keluarga', w:'#9a4fd0', ikon:'ibu', hal:potong(g('ayah ibu kakek nenek kakak adik'), 6) },
].map(k => ({ ...k, hal:k.hal.map(h => Array.isArray(h) ? { isi:h.map(x => ({ ...x, s:VOCAB[x.kata] || SUKU_TEMA[x.kata], k:'kata:' + x.kata })) } : h) }));
export const JUMLAH_HALAMAN = [...BUKU_BELAJAR, ...KELAS].reduce((t, b) => t + b.hal.length, 0);
export const KUNCI_MATERI = [...new Set([...BUKU_BELAJAR, ...KELAS].flatMap(b => b.hal.flatMap(h => h.isi.flatMap(x => [...suaraIsi(x), x.k2]))).filter(Boolean))];
