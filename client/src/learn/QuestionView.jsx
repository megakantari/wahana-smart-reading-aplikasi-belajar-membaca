import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom'; import { Art } from '../art.jsx'; import { say, stop, sfx, preload, onSpeak } from '../audio.js'; import { kataKey } from '../../../shared/keys.js';
import { Icon } from '../ui.jsx';
// Ucapan maskot dipilih bergantian supaya tidak membosankan.
let acak = 0; const gilir = n => 1 + (acak = (acak + 1 + Math.floor(Math.random() * (n - 1))) % n);
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const praise = () => 'umpan:benar-' + gilir(8), lagi = () => 'umpan:salah-' + gilir(3);
const sizeOf = t => t.length <= 3 ? 'xl' : t.length <= 9 ? 'l' : t.length <= 16 ? 'm' : 's';

// Tombol utama soal. Pada tantangan (duo) tombolnya pindah ke bilah bawah: PERIKSA atau LANJUT.
function Aksi({ duo, children }) { return duo ? duo.slot && createPortal(children, duo.slot) : children; }
const Periksa = ({ duo, siap, onClick }) => duo && <Aksi duo={duo}><button type="button" className="btn btn-big btn-g utama" disabled={!siap} onClick={onClick}>Periksa</button></Aksi>;

export function Scene({ imgs, small }) { return <div className={'scene' + (small ? ' scene-s' : '')}><i className="sun" /><i className="hill" /><div className="scene-row">{imgs.map((w, i) => <Art key={i} name={w} utuh className="tapme" />)}</div></div>; }
// Setiap kata bisa disentuh untuk didengar
export function Words({ text, on }) { return <>{text.split(' ').map((w, i) => <button type="button" key={i} className={'word' + (on ? ' on' : '')} onClick={() => say(kataKey(w))}>{w}</button>)}</>; }

/* Kontrak: onAnswer({given,correct,attempt,item,ms,hinted}), onDone(). Mode live: hint/reveal dikendalikan dari luar dan tidak pindah otomatis.
   duo {slot, ke, hasil}: tantangan anak. Pilih dulu, PERIKSA, lalu lembar hasil tampil; satu jawaban per giliran (ke = giliran sebelumnya). */
export default function QuestionView({ q, onAnswer = () => {}, onDone = () => {}, live = false, hint = false, reveal = false, readOnly = false, quiet = false, noRetry = false, duo = null }) {
  const t0 = useRef(Date.now()), hinted = useRef(false), done = useRef(false);
  useEffect(() => { t0.current = Date.now(); done.current = false; hinted.current = false; if (!quiet && q.say?.length) say(q.say); preload([...(q.hint || []), q.whole]); }, [q.id]);
  useEffect(() => { if (hint) { hinted.current = true; if (!quiet) say(q.hint || q.say); } }, [hint]);
  const answer = (given, correct, attempt, item) => onAnswer({ given, correct, attempt, item:item ?? q.item, ms:Date.now() - t0.current, hinted:hinted.current });
  const finish = async (ok = true, extra) => { if (done.current) return; done.current = true; if (ok === 'lanjut') { stop(); return onDone(true); } if (duo) { const k = ok ? praise() : 'umpan:jawaban'; (ok ? sfx.benar : sfx.salah)(); say([k, extra]); return duo.hasil(ok, k); } if (ok) sfx.benar(); if (live) { if (!quiet) say(ok ? [praise()] : []); return onDone(ok); } await Promise.race([say([ok ? praise() : 'umpan:jawaban', extra]), new Promise(r => setTimeout(r, 7000))]); await new Promise(r => setTimeout(r, 250)); onDone(ok); };
  const P = { q, answer, finish, hint, reveal, readOnly, quiet, live, noRetry, duo, markHint:() => { hinted.current = true; } };
  const V = { info:Info, deret:Deret, pilih:Pilih, susun:Susun, cocok:Cocok, balon:Balon, memori:Memori, baca:Baca }[q.kind];
  return <div className={'q q-' + q.kind} key={q.id}><V {...P} /></div>;
}
function Info({ q, finish, live, duo }) {
  const big = q.big, long = big.length > 6;
  return <><button type="button" className="flash" onClick={() => say(q.say)}><Art name={q.img} utuh className="jump" /><span className={'read flash-big' + (long ? ' long' : '')}>{big}</span>{q.word !== big && <span className="read flash-word">{big.length <= 2 ? <><mark>{q.word[0]}</mark>{q.word.slice(1)}</> : q.word}</span>}<span className="speaker"><Icon n="suara" /></span></button>
    {!live && <Aksi duo={duo}><button className="btn btn-big btn-g utama" onClick={() => finish2(finish)}>Lanjut <Icon n="kanan" /></button></Aksi>}</>;
}
const finish2 = f => { sfx.tap(); f('lanjut'); };
function Deret({ q, finish, live, duo }) {
  const [seen, setSeen] = useState([]);
  return <><Art name={q.img} size="min(26vh,150px)" className="jump" /><div className="deret">{q.items.map((s, i) => <button key={s} className={'read tile' + (seen.includes(s) ? ' seen' : '')} style={{ animationDelay:i * 70 + 'ms' }} onClick={() => { say('suku:' + s); setSeen(x => [...new Set([...x, s])]); }}>{s}</button>)}</div>
    {!live && <Aksi duo={duo}><button className="btn btn-big btn-g utama" disabled={seen.length < q.items.length} onClick={() => finish2(finish)}>{seen.length < q.items.length ? `Sentuh ${q.items.length - seen.length} lagi` : <>Lanjut <Icon n="kanan" /></>}</button></Aksi>}</>;
}
function Prompt({ q }) {
  const p = q.prompt || {}, txt = p.text;
  return <div className="prompt">
    {p.img && <Art name={p.img} size={p.text || p.ask ? 'min(22vh,140px)' : 'min(30vh,200px)'} className="jump" />}{p.imgs && <Scene imgs={p.imgs} small />}
    {Array.isArray(txt) ? <details className="passage" open={txt.join('').length < 260}><summary>Lihat bacaan</summary><p className="read">{txt.map((s, i) => <span key={i}>{s} </span>)}</p></details> : txt && <div className={'read ptext pt-' + sizeOf(txt)}>{txt}</div>}
    {p.ask && <div className="ask">{p.ask}</div>}
    {p.listen && !txt && <button type="button" className="listen" onClick={() => say(q.say)} aria-label="Putar suara"><Icon n="suara" /><i /><i /></button>}
  </div>;
}
function Pilih({ q, answer, finish, hint, reveal, readOnly, noRetry, markHint, live, duo }) {
  const opts = useMemo(() => live ? q.opts : shuffle(q.opts), [q.id]), [wrong, setWrong] = useState([]), [ok, setOk] = useState(false), [show, setShow] = useState(false), [pilihan, setPilihan] = useState(null), n = useRef(duo?.ke || 0);
  const img = !!opts[0].img, long = !img && opts.some(o => o.t.length > 12);
  const tap = (o, periksa) => {
    if (readOnly || ok || show || wrong.includes(o.v)) return; if (duo && pilihan !== o) { setPilihan(o); sfx.tap(); return; } if (duo && !periksa) return; const right = o.v === q.ans; answer(o.v, right, ++n.current);
    if (right) { setOk(true); finish(true, q.hint?.length === 1 ? q.hint[0] : null); return; }
    if (duo) { setWrong([o.v]); setShow(true); return finish(false, q.hint?.[0]); } sfx.salah(); if (noRetry) { setWrong([o.v]); return finish(false); } setWrong(w => [...w, o.v]);
    if (wrong.length + 1 >= opts.length - 1) { setShow(true); markHint(); finish(false, q.hint?.[0]); } else if (n.current >= 1 && q.hint) { markHint(); say([n.current > 1 ? 'umpan:petunjuk' : lagi(), ...q.hint]); } else say(lagi());
  };
  return <><Prompt q={q} /><div className={`opts ${img ? 'opts-img' : long ? 'opts-long' : opts.every(o => o.t.length <= 3) ? 'opts-txt opts-kecil' : 'opts-txt'}`} style={{ '--n':opts.length > 4 ? 3 : opts.length === 4 ? 2 : opts.length }}>{opts.map((o, i) => { const good = (ok || show || reveal) && o.v === q.ans;
    return <button type="button" key={o.v} style={{ animationDelay:i * 70 + 'ms' }} className={`opt ${pilihan === o && !ok && !show ? 'sel' : ''} ${wrong.includes(o.v) ? 'no' : ''} ${good ? 'yes' : ''} ${hint && !good && o.v !== q.ans && i === opts.findIndex(x => x.v !== q.ans) ? 'dim' : ''}`} onClick={() => tap(o)} aria-pressed={duo ? pilihan === o : undefined} aria-label={o.t || o.v}>{img ? <Art name={o.img} label="" /> : <span className={'read ot-' + sizeOf(opts.reduce((m, x) => x.t.length > m.length ? x.t : m, ''))}>{o.t}</span>}{good && <Icon n="cek" className="tick" />}</button>; })}</div><Periksa duo={duo} siap={pilihan && !ok && !show} onClick={() => tap(pilihan, true)} /></>;
}
function Susun({ q, answer, finish, hint, reveal, readOnly, noRetry, markHint, live, duo }) {
  const parts = q.ans.split('|'), tiles = useMemo(() => { const t = q.tiles.map((t, i) => ({ t, i })); let s = live ? t : shuffle(t); if (s.map(x => x.t).join('|') === q.ans && t.length > 1) s = [...s.slice(1), s[0]]; return s; }, [q.id]), [slots, setSlots] = useState([]), [st, setSt] = useState(''), n = useRef(duo?.ke || 0);
  const speak = t => say(q.sep ? kataKey(t) : t.length === 1 ? 'nama:' + t : 'suku:' + t);
  const add = x => { if (readOnly || st || slots.length >= parts.length) return; const s = [...slots, x]; setSlots(s); if (duo || s.length < parts.length) return speak(x.t); nilai(s); };
  const nilai = s => {
    const given = s.map(x => x.t).join('|'), right = given === q.ans; answer(given, right, ++n.current);
    if (right) { setSt('ok'); return finish(true, q.whole); } if (duo) { setSt('no'); return finish(false, q.whole); } sfx.salah(); setSt('no');
    if (noRetry) return finish(false); if (n.current >= 3) { markHint(); setTimeout(() => { setSlots(parts.map((t, i) => ({ t, i:-1 - i }))); setSt('ok'); finish(false, q.whole); }, 700); return; }
    markHint(); say([lagi(), ...(q.whole ? [q.whole] : q.say.slice(1))]); setTimeout(() => { setSlots(n.current > 1 ? [tiles.find(x => x.t === parts[0])] : []); setSt(''); }, 800); };
  const shown = reveal ? parts.map((t, i) => ({ t, i:-1 - i })) : slots, used = new Set(slots.map(s => s.i));
  return <>{q.imgs ? <Scene imgs={q.imgs} small /> : q.img && <Art name={q.img} size="min(26vh,170px)" className="jump" />}{!q.img && !q.imgs && <button type="button" className="listen" onClick={() => say(q.say)} aria-label="Putar suara"><Icon n="suara" /><i /><i /></button>}
    <div className={`slots ${q.sep ? 'sep' : ''} ${st}`}>{parts.map((_, i) => <button type="button" key={i} className={'slot read' + (shown[i] ? ' full' : '') + (hint && !shown[i] && i === shown.length ? ' ghost' : '')} onClick={() => !st && !readOnly && setSlots(s => duo ? s.filter((_, k) => k !== i) : s.slice(0, i))} aria-label={shown[i] ? 'Hapus ' + shown[i].t : 'Kotak kosong'}>{shown[i]?.t || (hint && i === shown.length ? parts[i] : '')}</button>)}</div>
    <div className={'tiles' + (q.sep ? ' sep' : '')}>{tiles.map((x, i) => <button type="button" key={x.i} style={{ animationDelay:i * 70 + 'ms' }} className={'tile read' + (used.has(x.i) ? ' used' : '')} disabled={used.has(x.i)} onClick={() => add(x)}>{x.t}</button>)}</div><Periksa duo={duo} siap={slots.length === parts.length && !st} onClick={() => nilai(slots)} /></>;
}
function Cocok({ q, answer, finish, readOnly, reveal, live }) {
  const right = useMemo(() => { let s = q.pairs.map((p, i) => ({ ...p.b, i })); if (live) return [...s.slice(1), s[0]]; const o = s; do s = shuffle(o); while (s.every((x, i) => x.i === i)); return s; }, [q.id]);
  const [sel, setSel] = useState(null), [ok, setOk] = useState([]), [bad, setBad] = useState(null), miss = useRef({}); const C = ['c1', 'c2', 'c3', 'c4'];
  const L = i => { if (readOnly || ok.includes(i)) return; setSel(i); say(q.pairs[i].say); }, Rr = i => { if (readOnly || ok.includes(i)) return; if (sel === null) return say(q.pairs[i].say);
    const it = q.pairs[sel].item; if (i === sel) { const k = (miss.current[sel] || 0) + 1; answer('cocok', true, k, it); const n = [...ok, i]; setOk(n); setSel(null); if (n.length === q.pairs.length) finish(true); else { sfx.ding(); say(q.pairs[i].say); } }
    else { miss.current[sel] = (miss.current[sel] || 0) + 1; answer('keliru', false, miss.current[sel], it); sfx.salah(); setBad(i); setTimeout(() => setBad(null), 500); say(lagi()); } };
  const Cell = ({ x, i, left }) => <button type="button" className={`pair ${ok.includes(i) || reveal ? 'ok ' + C[i] : ''} ${left && sel === i ? 'sel' : ''} ${!left && bad === i ? 'no' : ''}`} onClick={() => (left ? L : Rr)(i)}>{x.img ? <Art name={x.img} /> : <span className={'read ot-' + sizeOf(x.t)}>{x.t}</span>}</button>;
  return <div className="cocok"><div>{q.pairs.map((p, i) => <Cell key={i} x={p.a} i={i} left />)}</div><div>{right.map(x => <Cell key={x.i} x={x} i={x.i} />)}</div></div>;
}
function Balon({ q, answer, finish, readOnly, hint, reveal }) {
  const [pop, setPop] = useState([]), [bad, setBad] = useState(null), miss = useRef(0), COL = ['#f0544f', '#3fb2ee', '#ffc91f', '#5cc06a', '#ff8f2b', '#f58ac0'], need = q.items.filter(x => x === q.target).length;
  const tap = (t, i) => { if (readOnly || pop.includes(i)) return; if (t !== q.target) { miss.current++; sfx.salah(); setBad(i); setTimeout(() => setBad(null), 450); return say(q.say.slice(-1)); } sfx.pop(); const n = [...pop, i]; setPop(n); if (n.length === need) { answer('salah:' + miss.current, miss.current === 0, 1); if (miss.current) answer('selesai', true, 2); finish(true); } };
  return <div className="balloons">{q.items.map((t, i) => <button type="button" key={i} className={`balloon ${pop.includes(i) ? 'popped' : ''} ${bad === i ? 'no' : ''} ${(hint || reveal) && t === q.target ? 'glow' : ''}`} style={{ '--c':COL[i % 6], animationDelay:-(i * .7) + 's' }} onClick={() => tap(t, i)} aria-label={'Balon ' + t}><span className={'read ot-' + sizeOf(t)}>{t}</span></button>)}</div>;
}
function Memori({ q, finish, readOnly, reveal, live }) {
  const cards = useMemo(() => { const a = q.pairs.flatMap((p, i) => [{ ...p.a, i }, { ...p.b, i }]); return live ? a.map((_, k) => a[(k * 3) % a.length]) : shuffle(a); }, [q.id]), [up, setUp] = useState([]), [ok, setOk] = useState([]);
  const tap = k => { if (readOnly || up.length === 2 || up.includes(k) || ok.includes(cards[k].i)) return; sfx.tap(); const u = [...up, k]; setUp(u); if (u.length < 2) return say(q.pairs[cards[k].i].say);
    if (cards[u[0]].i === cards[u[1]].i) { const n = [...ok, cards[k].i]; setOk(n); setUp([]); sfx.ding(); say(q.pairs[cards[k].i].say); if (n.length === q.pairs.length) setTimeout(() => finish(true), 900); } else setTimeout(() => setUp([]), 1000); };
  return <div className="memori">{cards.map((c, k) => { const open = up.includes(k) || ok.includes(c.i) || reveal; return <button type="button" key={k} className={`mcard ${open ? 'open' : ''} ${ok.includes(c.i) ? 'ok' : ''}`} onClick={() => tap(k)} aria-label={open ? c.t || c.img : 'Kartu tertutup'}>{open ? c.img ? <Art name={c.img} /> : <span className={'read ot-' + sizeOf(c.t)}>{c.t}</span> : <Icon n="sarang" />}</button>; })}</div>;
}
function Baca({ q, finish, live, duo }) {
  const [cur, setCur] = useState(-1); useEffect(() => onSpeak(v => setCur(v ? q.say.indexOf(v.key) : -1)), [q.id]);
  return <><Scene imgs={q.img} />{q.title && <h2 className="btitle">{q.title}</h2>}<div className={'baca read' + (q.text.length > 1 ? ' multi' : '')}>{q.text.map((s, i) => <span key={i} className={'sent' + (cur === i ? ' cur' : '')}><Words text={s} /></span>)}</div>
    {!live && <div className="row center"><button className="btn btn-big btn-w" onClick={() => say(q.say)}><Icon n="suara" /> Dengar</button><Aksi duo={duo}><button className="btn btn-big btn-g utama" onClick={() => finish2(finish)}>Sudah baca <Icon n="kanan" /></button></Aksi></div>}</>;
}
