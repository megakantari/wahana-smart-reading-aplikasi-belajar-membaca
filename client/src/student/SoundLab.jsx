// Pojok Suara: anak bebas menyentuh dan mendengar huruf, bunyi, suku kata, kata, angka, dan berhitung. Tidak memengaruhi nilai.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { say, sfx, stop, preload, onSpeak } from '../audio.js'; import { Art } from '../art.jsx'; import { Icon } from '../ui.jsx'; import { praise, shuffle } from '../learn/QuestionView.jsx';
import { LETTER_WORD, VOCAB, VOWELS } from '../../../shared/vocab.js';
const AZ = [...'abcdefghijklmnopqrstuvwxyz'], AWAL = [...'bcdghjklmnprsty'], TAB = [['huruf', 'Huruf'], ['bunyi', 'Bunyi'], ['suku', 'Suku kata'], ['kata', 'Kata'], ['angka', 'Angka'], ['hitung', 'Berhitung']];
const useKini = () => { const [k, set] = useState(null); useEffect(() => onSpeak(v => set(v?.key || null)), []); return k; };
export default function SoundLab() {
  const [tab, setTab] = useState('huruf'), kini = useKini(); useEffect(() => stop, [tab]);
  const Ubin = ({ keys, children, className = '', label }) => { const l = [].concat(keys); return <button type="button" className={`labt ${className}` + (l.includes(kini) ? ' on' : '')} aria-label={label} onClick={() => say(l)}>{children}</button>; };
  return <main className="shelf lab"><h1>Pojok Suara</h1><p>Sentuh, dengarkan, lalu tirukan!</p><div className="labtabs" role="tablist">{TAB.map(([k, l]) => <button type="button" role="tab" aria-selected={tab === k} key={k} className={tab === k ? 'on' : ''} onClick={() => { sfx.tap(); setTab(k); }}>{l}</button>)}</div>
    {tab === 'huruf' && <div className="labgrid">{AZ.map(l => <Ubin key={l} keys={'huruf:' + l} label={'Huruf ' + l}><b className="read">{l.toUpperCase()}{l}</b><Art name={LETTER_WORD[l]} size={44} label="" /></Ubin>)}</div>}
    {tab === 'bunyi' && <><div className="labgrid">{AZ.map(l => <Ubin key={l} keys={'fonik:' + l} label={'Bunyi ' + l}><b className="read">{l}</b></Ubin>)}<Ubin keys={['fonik:e2']} label="Bunyi e seperti pada emas"><b className="read">e</b><small>seperti e·mas</small></Ubin></div><p className="note">Huruf e punya dua bunyi: seperti pada “ekor” dan seperti pada “emas”.</p></>}
    {tab === 'suku' && AWAL.map(c => <div className="labrow" key={c}><Ubin keys={'fonik:' + c} className="kons" label={'Bunyi ' + c}><b className="read">{c}</b></Ubin>{VOWELS.map(v => <Ubin key={v} keys={'suku:' + c + v}><b className="read">{c}{v}</b></Ubin>)}</div>)}
    {tab === 'kata' && <div className="labgrid lebar">{Object.keys(VOCAB).map(w => <Ubin key={w} keys={'kata:' + w}><Art name={w} size={64} label="" /><b className="read">{VOCAB[w].join('·')}</b></Ubin>)}</div>}
    {tab === 'angka' && <div className="labgrid">{[...Array.from({ length:21 }, (_, i) => i), 30, 40, 50, 60, 70, 80, 90, 100].map(n => <Ubin key={n} keys={'angka:' + n}><b className="read">{n}</b></Ubin>)}</div>}
    {tab === 'hitung' && <Hitung />}</main>;
}
const OP = { tambah:['+', 'Tambah', 'penjumlahan'], kurang:['−', 'Kurang', 'pengurangan'], kali:['×', 'Kali', 'perkalian'], bagi:['÷', 'Bagi', 'pembagian'] }, r = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
function soal(op) { let a, b, c; if (op === 'tambah') { a = r(1, 9); b = r(1, 9); c = a + b; } else if (op === 'kurang') { a = r(2, 10); b = r(1, a - 1); c = a - b; } else if (op === 'kali') { a = r(1, 5); b = r(1, 5); c = a * b; } else { b = r(2, 5); c = r(1, 5); a = b * c; } const s = new Set([c]); while (s.size < 3) s.add(Math.max(0, c + r(-4, 4))); return { a, b, c, op, opts:shuffle([...s]), benda:shuffle(['apel', 'bola', 'bintang', 'ikan', 'bunga'])[0], id:Math.random() }; }
function Hitung() {
  const [op, setOp] = useState('tambah'), [q, setQ] = useState(() => soal('tambah')), [ok, setOk] = useState(false), [no, setNo] = useState([]), hidup = useRef(true); useEffect(() => () => { hidup.current = false; }, []);
  const kunci = useMemo(() => ['angka:' + q.a, 'hitung:' + q.op, 'angka:' + q.b], [q.id]), penuh = [...kunci, 'hitung:sama-dengan', 'angka:' + q.c], baru = o => { const n = soal(o); setQ(n); setOk(false); setNo([]); };
  useEffect(() => { preload([...penuh, ...q.opts.map(n => 'angka:' + n)]); say([...kunci, 'hitung:berapa-hasil'], 90); }, [q.id]);
  const jawab = n => { if (ok || no.includes(n)) return; if (n === q.c) { setOk(true); sfx.benar(); say([praise(), ...penuh], 90); } else { setNo([...no, n]); sfx.salah(); say(['umpan:salah-2', ...kunci, 'hitung:berapa-hasil'], 90); } };
  const Benda = ({ n, coret = 0 }) => <span className="benda">{Array.from({ length:n }, (_, i) => <Art key={i} name={q.benda} size={30} label="" className={i >= n - coret ? 'coret' : ''} />)}</span>;
  return <section className="hitung"><div className="seg">{Object.entries(OP).map(([k, [s, l]]) => <button type="button" key={k} className={op === k ? 'on' : ''} onClick={() => { sfx.tap(); setOp(k); baru(k); }}><b aria-hidden="true">{s}</b> {l}</button>)}</div>
    <div className="persamaan read" aria-label={`${q.a} ${OP[q.op][1]} ${q.b}`}><span>{q.a}</span><i>{OP[q.op][0]}</i><span>{q.b}</span><i>=</i><span className={ok ? 'jadi' : 'tanya'}>{ok ? q.c : '?'}</span></div>
    <div className="gbr">{q.op === 'tambah' ? <><Benda n={q.a} /><Benda n={q.b} /></> : q.op === 'kurang' ? <Benda n={q.a} coret={q.b} /> : Array.from({ length:q.op === 'kali' ? q.a : q.b }, (_, i) => <Benda key={i} n={q.op === 'kali' ? q.b : q.c} />)}</div>
    <div className="opts opts-txt">{q.opts.map(n => <button type="button" key={n} className={`opt ${no.includes(n) ? 'no' : ''} ${ok && n === q.c ? 'yes' : ''}`} onClick={() => jawab(n)}><span className="read ot-l">{n}</span>{ok && n === q.c && <Icon n="cek" className="tick" />}</button>)}</div>
    <div className="row center"><button type="button" className="btn btn-w" onClick={() => say(ok ? penuh : [...kunci, 'hitung:berapa-hasil'], 90)}><Icon n="ulang" /> Ulangi</button><button type="button" className="btn btn-g" onClick={() => { sfx.tap(); baru(op); }}>Soal lain <Icon n="kanan" /></button></div></section>;
}
