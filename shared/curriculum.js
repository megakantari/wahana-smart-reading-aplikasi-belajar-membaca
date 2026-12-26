// Menyusun program 32 hari: 8 aktivitas per hari dengan jenis yang berbeda-beda.
import { VOCAB, LETTER_WORD, VOWELS, phaseOf } from './vocab.js';
import { SENTENCES, PARAGRAPHS, STORIES, UI_TEXTS, BUKU, MAIN } from './texts.js';
import { KUNCI_MATERI } from './materi.js'; import { EXTRA_KEYS, kataKey, phonics } from './keys.js';

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uniq = a => [...new Set(a)];
const pick = (pool, n, not = []) => shuf(uniq(pool).filter(x => !not.includes(x))).slice(0, n);
const T = s => 'teks:' + s;
// f/v, k/q, s/x berbunyi sama, jadi tidak boleh saling menjadi pilihan pengecoh pada soal bunyi.
const SEBUNYI = { f:'v', v:'f', k:'q', q:'k', s:'x', x:'s' }, beda = (l, o) => o.map((x, i) => x === SEBUNYI[l] ? 'tmp'.split('').find(c => c !== l && !o.includes(c)) : x);
const WORDS = Object.keys(VOCAB);
const ALL = 'abcdefghijklmnopqrstuvwxyz'.split('');
const cyc = (a, n) => Array.from({ length: n }, (_, i) => a[i % a.length]);

const act = (type, title, instr, qs) => ({ type, title, instruction: instr, questions: qs });
const pilih = (skill, item, say, prompt, opts, ans, extra = {}) => ({ kind: 'pilih', skill, item, scored: 1, say, prompt, opts: shuf(opts), ans, ...extra });
const im = w => ({ v: w, img: w }), tx = s => ({ v: s, t: s });

/* ---------- 1–4 huruf ---------- */
const G1 = [['a','i','u','e','o'], ['b','m','p','t','n','s','k'], ['l','d','g','h','r','j','c'], ['w','y','f','v','z','q','x']];
function dayHuruf(i) {
  const L = G1[i], seen = i ? G1.slice(0, i + 1).flat() : ALL.slice(0, 12), S = shuf(L);
  const others = (l, n) => pick(i ? seen : [...L, 'b', 'm', 's'], n, [l]);
  return [
    act('kenal', 'Kenalan dengan Huruf', 'Sentuh kartunya dan dengarkan.', L.map(l => ({ kind:'info', skill:'huruf', item:l, scored:0, big:l.toUpperCase() + l, img:LETTER_WORD[l], word:LETTER_WORD[l], say:['huruf:' + l] }))),
    act('dengar', 'Dengar, Lalu Pilih', 'Dengarkan, lalu pilih huruf yang benar.', S.map(l => pilih('huruf', l, [T('Mana huruf ini?'), 'nama:' + l], { listen:1 }, [l, ...others(l, 2)].map(tx), l, { hint:['huruf:' + l] }))),
    act('balon', 'Pecahkan Balon', 'Pecahkan semua balon dengan huruf yang disebut.', S.slice(0, 4).map(l => ({ kind:'balon', skill:'huruf', item:l, scored:1, say:[T('Pecahkan semua balon dengan huruf ini.'), 'nama:' + l], target:l, items:shuf([l, l, l, ...others(l, 2), ...others(l, 3)]).slice(0, 8).concat() }))),
    act('gambar', 'Cari Gambarnya', 'Pilih gambar yang diawali huruf ini.', shuf(L).slice(0, 6).map(l => pilih('huruf', l, [T('Gambar mana yang diawali huruf ini?'), 'nama:' + l], { text:l.toUpperCase() + ' ' + l }, [l, ...pick(ALL, 2, [l])].map(x => im(LETTER_WORD[x])), LETTER_WORD[l], { hint:['huruf:' + l] }))),
    act('cocok', 'Huruf Besar dan Kecil', 'Pasangkan huruf besar dengan huruf kecilnya.', [S.slice(0, 3), S.slice(-3)].map(p => ({ kind:'cocok', skill:'huruf', item:p.join(''), scored:1, say:[T('Pasangkan huruf besar dengan huruf kecilnya.')], pairs:p.map(l => ({ item:l, a:{ t:l.toUpperCase() }, b:{ t:l }, say:'nama:' + l })) }))),
    act('memori', 'Kartu Ajaib', 'Buka dua kartu yang sama.', [{ kind:'memori', skill:'huruf', item:S.slice(0, 4).join(''), scored:0, say:[T('Cari kartu huruf dan gambar yang berpasangan.')], pairs:S.slice(0, 4).map(l => ({ a:{ t:l }, b:{ img:LETTER_WORD[l] }, say:'huruf:' + l })) }]),
    act('tebak', 'Tebak Huruf Awal', 'Lihat gambarnya. Apa huruf awalnya?', shuf(L).slice(0, 6).map(l => pilih('huruf', l, [T('Apa huruf awal gambar ini?'), 'kata:' + LETTER_WORD[l]], { img:LETTER_WORD[l] }, [l, ...others(l, 2)].map(tx), l, { hint:['huruf:' + l] }))),
    act('kilat', 'Lebah Kilat', 'Pilih hurufnya secepat kamu bisa. Santai saja, ya!', cyc(S, 8).map(l => pilih('huruf', l, ['nama:' + l], { listen:1 }, [l, ...others(l, 2)].map(tx), l))),
  ];
}
/* ---------- 5–8 bunyi ---------- */
const G2 = [['a','i','u','e','o','m','b'], ['p','t','n','s','k','l'], ['d','g','h','r','j','c'], ['w','y','f','v','z','b','m']];
function dayBunyi(i) {
  const L = G2[i], S = shuf(L), cons = L.filter(l => !VOWELS.includes(l)), wordsBy = l => WORDS.filter(w => w[0] === l);
  const pool = G2.slice(0, i + 1).flat(), oth = (l, n) => pick(i ? pool : ALL, n, [l]);
  const V = VOWELS, syl = cyc(cons, 6).map((c, n) => c + V[n % 5]);
  return [
    act('kenal', 'Dengarkan Bunyinya', 'Sentuh huruf dan tirukan bunyinya.', L.map(l => ({ kind:'info', skill:'bunyi', item:l, scored:0, big:l, img:LETTER_WORD[l], word:LETTER_WORD[l], say:['nama:' + l, ...phonics(l)] }))),
    act('tebak', 'Tebak Bunyi Awal', 'Dengarkan katanya. Apa bunyi awalnya?', S.slice(0, 6).map(l => { const w = pick(wordsBy(l), 1)[0]; return pilih('bunyi', l, [T('Kata ini diawali huruf apa?'), 'kata:' + w], { img:w }, [l, ...oth(l, 2)].map(tx), l, { hint:['kata:' + w, 'nama:' + l] }); })),
    act('gambar', 'Bunyi yang Sama', 'Pilih gambar dengan bunyi awal yang sama.', S.slice(0, 6).map(l => { const w = pick(wordsBy(l), 1)[0]; return pilih('bunyi', l, [T('Mana gambar yang diawali bunyi ini?'), ...phonics(l)], { text:l, listen:1 }, [w, ...pick(WORDS.filter(x => x[0] !== l), 2)].map(im), w, { hint:['kata:' + w] }); })),
    act('dengar', 'Telinga Tajam', 'Dengarkan bunyinya, lalu pilih hurufnya.', S.map(l => pilih('bunyi', l, [T('Huruf apa yang berbunyi seperti ini?'), ...phonics(l)], { listen:1 }, [l, ...beda(l, oth(l, 2))].map(tx), l, { hint:['huruf:' + l] }))),
    act('cocok', 'Jodohkan Bunyi dan Gambar', 'Pasangkan huruf dengan gambarnya.', [S.slice(0, 3), S.slice(-3)].map(p => ({ kind:'cocok', skill:'bunyi', item:p.join(''), scored:1, say:[T('Pasangkan huruf dengan gambar yang tepat.')], pairs:p.map(l => ({ item:l, a:{ t:l }, b:{ img:LETTER_WORD[l] }, say:'huruf:' + l })) }))),
    act('susun', 'Gabung Dua Bunyi', 'Susun huruf menjadi suku kata.', syl.slice(0, 5).map(s => ({ kind:'susun', skill:'bunyi', item:s[0], scored:1, say:[T('Susun huruf menjadi bunyi ini.'), 'suku:' + s], tiles:shuf([...s, pick(VOWELS, 1, [...s])[0]]), ans:[...s].join('|'), whole:'suku:' + s }))),
    act('lengkapi', 'Huruf yang Hilang', 'Pilih huruf yang hilang.', S.slice(0, 6).map(l => { const w = LETTER_WORD[l]; return pilih('bunyi', l, [T('Huruf apa yang hilang?'), 'kata:' + w], { img:w, text:'_' + w.slice(1) }, [l, ...oth(l, 2)].map(tx), l, { hint:['huruf:' + l] }); })),
    act('kilat', 'Lebah Kilat', 'Pilih hurufnya secepat kamu bisa. Santai saja, ya!', cyc(S, 8).map(l => pilih('bunyi', l, ['kata:' + LETTER_WORD[l]], { img:LETTER_WORD[l] }, [l, ...oth(l, 2)].map(tx), l))),
  ];
}
/* ---------- 9–12 suku kata ---------- */
const G3 = [['b','m','p'], ['t','s','k','l'], ['d','n','g','r'], ['j','c','h','y']];
const sylWord = s => WORDS.find(w => VOCAB[w][0] === s) || WORDS.find(w => VOCAB[w].includes(s));
function daySuku(i) {
  const C = G3[i], all = C.flatMap(c => VOWELS.map(v => c + v)), S = shuf(all);
  const near = (s, n) => shuf(uniq([...VOWELS.map(v => s[0] + v), ...G3.flat().map(c => c + s[1])]).filter(x => x !== s)).slice(0, n);
  const pics = shuf(all.filter(s => WORDS.some(w => VOCAB[w][0] === s))), P = cyc(pics, 6);
  return [
    act('kenal', 'Kereta Suku Kata', 'Sentuh, dengarkan, lalu tirukan.', C.map(c => ({ kind:'deret', skill:'suku', item:c, scored:0, say:[T('Sentuh setiap suku kata dan tirukan.')], items:VOWELS.map(v => c + v), img:LETTER_WORD[c] }))),
    act('dengar', 'Dengar Suku Kata', 'Dengarkan, lalu pilih suku katanya.', S.slice(0, 7).map(s => pilih('suku', s, [T('Pilih suku kata ini.'), 'suku:' + s], { listen:1 }, [s, ...near(s, 2)].map(tx), s, { hint:['nama:' + s[0], 'nama:' + s[1], 'suku:' + s] }))),
    act('susun', 'Susun Huruf', 'Susun huruf menjadi suku kata.', shuf(all).slice(0, 5).map(s => ({ kind:'susun', skill:'suku', item:s, scored:1, say:[T('Susun huruf menjadi suku kata ini.'), 'suku:' + s], tiles:shuf([...s, ...pick([...VOWELS, ...C], 2, [...s])]), ans:[...s].join('|'), whole:'suku:' + s }))),
    act('balon', 'Balon Suku Kata', 'Pecahkan balon yang bunyinya sama.', shuf(all).slice(0, 4).map(s => ({ kind:'balon', skill:'suku', item:s, scored:1, say:[T('Pecahkan semua balon dengan suku kata ini.'), 'suku:' + s], target:s, items:shuf([s, s, s, ...near(s, 5)]) }))),
    act('gambar', 'Suku Awal Gambar', 'Pilih suku kata awal gambar ini.', P.map(s => { const w = pick(WORDS.filter(x => VOCAB[x][0] === s), 1)[0]; return pilih('suku', s, [T('Apa suku kata awal gambar ini?'), 'kata:' + w], { img:w }, [s, ...near(s, 2)].map(tx), s, { hint:['suku:' + s] }); })),
    act('memori', 'Kartu Ajaib', 'Buka dua kartu yang sama.', [{ kind:'memori', skill:'suku', item:S.slice(0, 4).join(','), scored:0, say:[T('Cari dua suku kata yang sama.')], pairs:S.slice(0, 4).map(s => ({ a:{ t:s }, b:{ t:s }, say:'suku:' + s })) }]),
    act('lengkapi', 'Lengkapi Kata', 'Pilih suku kata yang hilang.', P.slice(0, 5).map(s => { const w = pick(WORDS.filter(x => VOCAB[x][0] === s && VOCAB[x].length > 1), 1)[0] || sylWord(s); return pilih('suku', s, [T('Suku kata apa yang hilang?'), 'kata:' + w], { img:w, text:'__' + VOCAB[w].slice(1).join('') }, [s, ...near(s, 2)].map(tx), s, { hint:['suku:' + s, 'kata:' + w] }); })),
    act('kilat', 'Lebah Kilat', 'Pilih suku katanya secepat kamu bisa. Santai saja, ya!', shuf(all).slice(0, 8).map(s => pilih('suku', s, ['suku:' + s], { listen:1 }, [s, ...near(s, 2)].map(tx), s))),
  ];
}
/* ---------- 13–20 kata ---------- */
const G4 = [ 'bola buku baju batu sapu sapi dadu'.split(' '), 'kaki kuda topi roti palu labu gigi'.split(' '), 'meja madu susu padi pita dasi kopi'.split(' '), 'foto sofa rusa peta mata nasi keju paku'.split(' '),
  'api ibu kue ikan apel ular ayam awan'.split(' '), 'bebek cicak bulan rumah balon telur kapal gelas'.split(' '), 'kucing burung payung bintang monyet pisang bunga sendok'.split(' '), 'sepatu boneka celana kereta kelapa kelinci harimau sekolah'.split(' ') ];
const allSyl = uniq(Object.values(VOCAB).flat());
function dayKata(i) {
  const W = G4[i], S = shuf(W), sk = i < 4 ? 'gabung' : 'kata', seen = G4.slice(0, i + 1).flat();
  const oth = (w, n) => { const near = seen.filter(x => x !== w && (x[0] === w[0] || x.slice(-1) === w.slice(-1))); return uniq([...shuf(near), ...pick(WORDS, 8, [w])]).slice(0, n); };
  const susun = (w, n = 1) => ({ kind:'susun', skill:sk, item:w, scored:1, img:w, say:[T('Susun suku kata menjadi kata ini.'), 'kata:' + w], tiles:shuf([...VOCAB[w], ...pick(allSyl, n, VOCAB[w])]), ans:VOCAB[w].join('|'), whole:'kata:' + w });
  return [
    act('kenal', 'Kata Baru Hari Ini', 'Sentuh suku katanya, lalu gabungkan.', W.slice(0, 6).map(w => ({ kind:'info', skill:sk, item:w, scored:0, big:VOCAB[w].join('·'), img:w, word:w, say:[...VOCAB[w].map(s => 'suku:' + s), 'kata:' + w] }))),
    act('susun', 'Jembatan Suku Kata', 'Susun suku kata menjadi kata.', S.slice(0, 5).map(w => susun(w))),
    act('gambar', 'Baca, Lalu Cari', 'Baca katanya, lalu pilih gambarnya.', shuf(W).slice(0, 6).map(w => pilih(sk, w, [T('Baca kata ini, lalu pilih gambarnya.')], { text:w }, [w, ...oth(w, 2)].map(im), w, { hint:[...VOCAB[w].map(s => 'suku:' + s), 'kata:' + w] }))),
    act('cocok', 'Jodohkan Kata', 'Pasangkan kata dengan gambarnya.', [S.slice(0, 3), S.slice(-3)].map(p => ({ kind:'cocok', skill:sk, item:p.join(','), scored:1, say:[T('Pasangkan kata dengan gambarnya.')], pairs:p.map(w => ({ item:w, a:{ t:w }, b:{ img:w }, say:'kata:' + w })) }))),
    i % 2 ? act('memori', 'Kartu Ajaib', 'Buka dua kartu yang sama.', [{ kind:'memori', skill:sk, item:S.slice(0, 4).join(','), scored:0, say:[T('Cari kartu kata dan gambar yang berpasangan.')], pairs:S.slice(0, 4).map(w => ({ a:{ t:w }, b:{ img:w }, say:'kata:' + w })) }])
      : act('balon', 'Balon Kata', 'Pecahkan balon dengan kata yang disebut.', S.slice(0, 4).map(w => ({ kind:'balon', skill:sk, item:w, scored:1, say:[T('Pecahkan semua balon dengan kata ini.'), 'kata:' + w], target:w, items:shuf([w, w, w, ...oth(w, 4)]) }))),
    act('lengkapi', 'Suku Kata Hilang', 'Pilih suku kata yang hilang.', shuf(W).filter(w => VOCAB[w].length > 1).slice(0, 5).map(w => { const k = VOCAB[w], n = k.length - 1; return pilih(sk, w, [T('Suku kata apa yang hilang?'), 'kata:' + w], { img:w, text:k.slice(0, n).join('') + '__' }, [k[n], ...pick(allSyl.filter(s => s.length === k[n].length), 2, [k[n]])].map(tx), k[n], { hint:['suku:' + k[n], 'kata:' + w] }); })),
    act('tebak', 'Kata Apa Ini?', 'Lihat gambarnya, lalu pilih katanya.', shuf(W).slice(0, 6).map(w => pilih(sk, w, [T('Mana tulisan untuk gambar ini?')], { img:w }, [w, ...oth(w, 2)].map(tx), w, { hint:['kata:' + w] }))),
    act('kilat', 'Lebah Kilat', 'Baca katanya secepat kamu bisa. Santai saja, ya!', cyc(S, 8).map(w => pilih(sk, w, [], { text:w }, [w, ...oth(w, 2)].map(im), w))),
  ];
}
/* ---------- 21–24 kalimat ---------- */
const wordsOf = s => s.toLowerCase().replace(/[^a-z\s-]/g, '').split(/\s+/);
function dayKalimat(i) {
  const S = SENTENCES[i], sk = 'kalimat';
  const blank = ([t, , q]) => t.replace(new RegExp(q, 'i'), '____');
  const subj = s => s[1].find(x => x !== s[2]) || s[1][0];
  const focus = S.map(s => s[2]);
  return [
    act('kenal', 'Pemanasan Kata', 'Sentuh kata dan bacalah.', S.map(s => ({ kind:'info', skill:sk, item:s[2], scored:0, big:s[2], img:s[2], word:s[2], say:['kata:' + s[2]] }))),
    act('baca', 'Baca Bersama', 'Baca kalimatnya. Sentuh kata yang sulit.', S.map(s => ({ kind:'baca', skill:sk, item:s[0], scored:0, text:[s[0]], img:s[1], say:[T(s[0])] }))),
    act('gambar', 'Kalimat dan Gambar', 'Baca kalimatnya, lalu pilih gambarnya.', shuf(S).map(s => pilih(sk, s[0], [T('Baca kalimat ini, lalu pilih gambar yang cocok.')], { text:s[0] }, [s[2], ...s[3]].map(im), s[2], { hint:[T(s[0])] }))),
    act('susun', 'Susun Kalimat', 'Susun kata menjadi kalimat.', shuf(S).slice(0, 4).map(s => ({ kind:'susun', skill:sk, item:s[0], scored:1, sep:1, say:[T('Susun kata menjadi kalimat ini.'), T(s[0])], imgs:s[1], tiles:shuf(s[0].split(' ')), ans:s[0].split(' ').join('|'), whole:T(s[0]) }))),
    act('lengkapi', 'Lengkapi Kalimat', 'Pilih kata yang tepat.', shuf(S).map(s => pilih(sk, s[0], [T('Kata apa yang hilang?')], { imgs:s[1], text:blank(s) }, [s[2], ...s[3]].map(tx), s[2], { hint:[T(s[0])] }))),
    act('dengar', 'Kalimat Mana?', 'Dengarkan, lalu pilih kalimatnya.', shuf(S).slice(0, 5).map(s => pilih(sk, s[0], [T('Pilih kalimat yang kamu dengar.'), T(s[0])], { listen:1 }, [s[0], ...s[3].map(d => s[0].replace(new RegExp(s[2], 'i'), m => m[0] === m[0].toUpperCase() ? d[0].toUpperCase() + d.slice(1) : d))].map(tx), s[0], { hint:[T(s[0])] }))),
    act('memori', 'Kartu Ajaib', 'Buka dua kartu yang sama.', [{ kind:'memori', skill:sk, item:focus.join(','), scored:0, say:[T('Cari kartu kata dan gambar yang berpasangan.')], pairs:uniq(focus).slice(0, 4).map(w => ({ a:{ t:w }, b:{ img:w }, say:'kata:' + w })) }]),
    act('kilat', 'Lebah Kilat', 'Baca kalimatnya secepat kamu bisa. Santai saja, ya!', shuf(S).map(s => pilih(sk, s[0], [], { text:s[0] }, [s[2], ...s[3]].map(im), s[2]))),
  ];
}
const tanya = (sk, title) => ([q, a, d, img], text) => pilih(sk, title, [T(q)], { ask:q, text }, [a, ...d].map(img ? im : tx), a);
/* ---------- 25–28 paragraf ---------- */
function dayParagraf(i) {
  const P = PARAGRAPHS[i], sk = 'paragraf', sents = P.flatMap(p => p.s.map(s => ({ s, p })));
  const kws = uniq(P.flatMap(p => p.img)).filter(w => VOCAB[w]);
  return [
    act('kenal', 'Kata Kunci Bacaan', 'Sentuh kata dan bacalah.', kws.map(w => ({ kind:'info', skill:sk, item:w, scored:0, big:w, img:w, word:w, say:['kata:' + w] }))),
    ...P.flatMap(p => [
      act('baca', 'Bacaan: ' + p.title, 'Baca pelan-pelan. Sentuh kata yang sulit.', [{ kind:'baca', skill:sk, item:p.title, scored:0, title:p.title, text:p.s, img:p.img, say:p.s.map(T) }, ...p.q.map(q => ({ ...tanya(sk, p.title)(q, p.s), hint:p.s.map(T) }))]),
      act('susun', 'Urutkan: ' + p.title, 'Susun kata menjadi kalimat dari bacaan.', p.s.filter(s => s.split(' ').length <= 6).slice(0, 3).map(s => ({ kind:'susun', skill:sk, item:p.title, scored:1, sep:1, imgs:p.img, say:[T('Susun kata menjadi kalimat ini.'), T(s)], tiles:shuf(s.split(' ')), ans:s.split(' ').join('|'), whole:T(s) }))),
    ]),
    act('benar', 'Ada di Bacaan?', 'Apakah kalimat ini ada di bacaan?', P.map((p, n) => { const o = P[1 - n]; return [[p.s[0], 1], [o.s[1], 0], [p.s[2], 1]].map(([s, y]) => pilih(sk, p.title, [T('Apakah kalimat ini ada di dalam bacaan?'), T(s)], { ask:s, text:p.s }, ['Ada', 'Tidak ada'].map(tx), y ? 'Ada' : 'Tidak ada', { hint:p.s.map(T) })); }).flat()),
    act('dengar', 'Kalimat Mana?', 'Dengarkan, lalu pilih kalimatnya.', shuf(sents).slice(0, 5).map(({ s, p }) => pilih(sk, p.title, [T('Pilih kalimat yang kamu dengar.'), T(s)], { listen:1 }, [s, ...pick(sents.map(x => x.s), 2, [s])].map(tx), s, { hint:[T(s)] }))),
    act('kilat', 'Lebah Kilat', 'Jawab secepat kamu bisa. Santai saja, ya!', P.flatMap(p => p.q.map(q => tanya(sk, p.title)(q, p.s)))),
  ];
}
/* ---------- 29–32 cerita ---------- */
function dayCerita(i) {
  const c = STORIES[i], sk = 'paham', pg = c.pages, txt = pg.map(p => p[0]);
  const Q = q => ({ ...tanya(sk, c.title)(q, txt), hint:txt.map(T) });
  const kws = uniq(pg.flatMap(p => p[1])).filter(w => VOCAB[w]);
  const order = [0, 2, 4].map(n => ({ v:txt[n], t:txt[n] }));
  const list = [
    act('kenal', 'Tokoh dan Benda', 'Kenali isi cerita kita hari ini.', kws.slice(0, 5).map(w => ({ kind:'info', skill:sk, item:w, scored:0, big:w, img:w, word:w, say:['kata:' + w] }))),
    act('cerita', 'Cerita: ' + c.title, 'Dengarkan dan baca ceritanya.', pg.map((p, n) => ({ kind:'baca', skill:sk, item:c.title, scored:0, title:n ? '' : c.title, text:[p[0]], img:p[1], say:[T(p[0])] }))),
    act('tanya', 'Tanya Jawab Cerita', 'Jawab pertanyaan tentang cerita.', c.q.map(Q)),
    act('urut', 'Awal Cerita', 'Ingat urutan ceritanya.', [
      pilih(sk, c.title, [T('Apa yang terjadi paling awal?')], { ask:'Apa yang terjadi paling awal?' }, order, txt[0], { hint:[T(txt[0])] }),
      pilih(sk, c.title, [T('Apa yang terjadi paling akhir?')], { ask:'Apa yang terjadi paling akhir?' }, [1, 3, 5].map(n => tx(txt[n])), txt[5], { hint:[T(txt[5])] })]),
    act('gambar', 'Gambar Cerita', 'Baca, lalu pilih gambar yang cocok.', pg.slice(1).map(p => { const a = p[1].find(w => VOCAB[w]) || p[1][0]; return pilih('kalimat', p[0], [T('Baca kalimat ini, lalu pilih gambar yang cocok.')], { text:p[0] }, [a, ...pick(WORDS, 2, p[1])].map(im), a, { hint:[T(p[0])] }); })),
  ];
  if (i < 3) return [...list,
    act('susun', 'Susun Kalimat Cerita', 'Susun kata menjadi kalimat.', txt.filter(s => s.split(' ').length <= 7).slice(0, 3).map(s => ({ kind:'susun', skill:'kalimat', item:s, scored:1, sep:1, say:[T('Susun kata menjadi kalimat ini.'), T(s)], imgs:pg.find(p => p[0] === s)[1], tiles:shuf(s.split(' ')), ans:s.split(' ').join('|'), whole:T(s) }))),
    act('memori', 'Kartu Ajaib', 'Buka dua kartu yang sama.', [{ kind:'memori', skill:sk, item:c.title, scored:0, say:[T('Cari kartu kata dan gambar yang berpasangan.')], pairs:uniq([...kws, 'bunga', 'pohon', 'rumah']).slice(0, 4).map(w => ({ a:{ t:w }, b:{ img:w }, say:'kata:' + w })) }]),
    act('kilat', 'Lebah Kilat', 'Jawab secepat kamu bisa. Santai saja, ya!', c.q.map(q => ({ ...Q(q), hint:undefined })))];
  // Hari 32: evaluasi akhir, tiga bagian mencakup kedelapan kemampuan
  const grab = (day, type, n) => shuf(program[day - 1].activities.find(a => a.type === type).questions.filter(q => q.scored)).slice(0, n).map(q => ({ ...q }));
  return [...list,
    act('evaluasi', 'Final 1: Huruf dan Bunyi', 'Tunjukkan semua yang sudah kamu pelajari!', [...grab(2, 'dengar', 2), ...grab(3, 'dengar', 2), ...grab(4, 'dengar', 1), ...grab(6, 'dengar', 2), ...grab(7, 'tebak', 3)]),
    act('evaluasi', 'Final 2: Suku Kata dan Kata', 'Kamu pasti bisa!', [...grab(10, 'dengar', 2), ...grab(12, 'dengar', 2), ...grab(14, 'susun', 2), ...grab(16, 'gambar', 2), ...grab(18, 'gambar', 2), ...grab(20, 'gambar', 2)]),
    act('evaluasi', 'Final 3: Kalimat dan Bacaan', 'Sedikit lagi menjadi Bintang Wahana!', [...grab(22, 'gambar', 2), ...grab(24, 'lengkapi', 2), ...program[27].activities.filter(a => a.type === 'baca').flatMap(a => a.questions.filter(q => q.scored).map(q => ({ ...q }))), ...[0, 1, 2].map(n => { const s = STORIES[n]; return { ...tanya(sk, s.title)(s.q[3], s.pages.map(p => p[0])), hint:s.pages.map(p => T(p[0])) }; })]),
  ];
}
const program = [];
for (let d = 1; d <= 32; d++) {
  const i = (d - 1) % 4, ph = phaseOf(d);
  const f = [dayHuruf, dayBunyi, daySuku, n => dayKata(n), n => dayKata(n + 4), dayKalimat, dayParagraf, dayCerita][ph.id - 1];
  const focus = [() => G1[i].join(' '), () => G2[i].join(' '), () => G3[i].map(c => c + 'a').join(' '), () => G4[i].slice(0, 4).join(', '), () => G4[i + 4].slice(0, 4).join(', '), () => SENTENCES[i][0][0], () => PARAGRAPHS[i].map(p => p.title).join(', '), () => STORIES[i].title][ph.id - 1]();
  program.push({ day:d, phase:ph.id, title:`${ph.land} ${i + 1}`, focus, activities:f(i) });
}
export const PROGRAM = program;

// Semua kunci audio narator. Ucapan maskot ada di WAWA_KEYS (keys.js).
export function allAudioKeys() {
  const K = new Set([...Object.values(UI_TEXTS).map(T), ...Object.values(MAIN).map(T), ...KUNCI_MATERI, ...BUKU.flatMap(b => [T(b.title), ...b.q.map(q => T(q[0])), ...b.pages.flatMap(p => [T(p[0]), ...p[0].split(' ').map(kataKey)])]), ...EXTRA_KEYS]);
  ALL.forEach(l => ['nama:' + l, 'huruf:' + l, ...phonics(l)].forEach(k => K.add(k)));
  G3.flat().forEach(c => VOWELS.forEach(v => K.add('suku:' + c + v)));
  WORDS.forEach(w => { K.add('kata:' + w); VOCAB[w].forEach(s => K.add('suku:' + s)); });
  for (const d of program) for (const a of d.activities) {
    K.add(T(a.instruction));
    for (const q of a.questions) {
      [...(q.say || []), ...(q.hint || []), ...(q.pairs || []).map(p => p.say), q.whole].filter(Boolean).forEach(k => K.add(k));
      if (q.kind === 'baca' || q.sep) [...(q.text || []), ...(q.sep ? q.tiles : [])].forEach(s => s.split(/\s+/).forEach(w => { const k = kataKey(w); if (k.length > 5) K.add(k); }));
      if (q.kind === 'pilih') q.opts.forEach(o => { if (o.t && o.t.length > 1) K.add(o.t.includes(' ') || ['Ada','Wawa','Lala','Bimo'].includes(o.t) ? T(o.t) : VOCAB[o.t] ? 'kata:' + o.t : /^(a|i|u|e|o|[a-z]{2,3})$/.test(o.t) ? 'suku:' + o.t : 'kata:' + o.t.toLowerCase()); });
    }
  }
  return [...K];
}
