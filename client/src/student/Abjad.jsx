// Negeri Abjad: mengenal 26 huruf sebelum tantangan. Tiap huruf: kenalan, menebalkan huruf kecil dan besar, menangkap huruf, lalu soal bergambar.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { say, stop, sfx, preload } from '../audio.js'; import { Art, Gambar } from '../art.jsx'; import { Icon } from '../ui.jsx'; import { Bisu } from '../suara.jsx'; import { uid, post } from '../api.js'; import { Confetti } from '../learn/Player.jsx'; import { Tebal, Tangkap, acakDari, shuffle } from '../learn/Main.jsx';
import { VOCAB, LETTER_WORD } from '../../../shared/vocab.js'; import { MAIN } from '../../../shared/texts.js'; import { phonics } from '../../../shared/keys.js';
export const ABJAD = [...'abcdefghijklmnopqrstuvwxyz']; const T = k => 'teks:' + MAIN[k], kunci = id => 'wsr-abjad-' + id;
const bersih = s => ABJAD.filter(l => String(s || '').includes(l)).join('');
const lokal = id => { try { return bersih(localStorage.getItem(kunci(id))); } catch { return ''; } };
// Huruf yang sudah dikenal disimpan di perangkat dan di server; keduanya digabung.
export function useAbjad(id, server) {
  const [s, setS] = useState(() => bersih(lokal(id) + (server || ''))), kirim = x => post('/student/abjad', { huruf:x }).catch(() => {});
  useEffect(() => { const x = bersih(lokal(id) + (server || '')); setS(x); if (server !== undefined && x.length > bersih(server).length) kirim(x); }, [server]);
  return [s, l => { const x = bersih(s + lokal(id) + l); try { localStorage.setItem(kunci(id), x); } catch { /* mode privat */ } setS(x); kirim(x); }];
}
export const KartuAbjad = ({ kenal, onClick }) => <section className="abjadk"><Gambar name="papan_belajar" /><div><h2>Negeri Abjad A–Z</h2><p>{kenal.length === 26 ? 'Semua huruf sudah kamu kenal!' : kenal.length ? `${kenal.length} dari 26 huruf sudah kamu kenal` : 'Kenalan dulu dengan semua huruf, yuk!'}</p><i className="bar2"><i style={{ width:kenal.length / 26 * 100 + '%' }} /></i></div><button className="btn btn-b" onClick={onClick}>{kenal.length === 26 ? 'Main lagi' : 'Buka'}</button></section>;

export default function Abjad({ kenal, tandai, soal, onHasil, onClose }) {
  const [l, setL] = useState(null), [lagu, setLagu] = useState(-1), kini = ABJAD.find(x => !kenal.includes(x)), jalan = useRef(0);
  useEffect(() => { say(T(kenal.length === 26 ? 'lengkap' : 'abjad')); return () => { jalan.current++; stop(); }; }, []);
  const nyanyi = async () => { const me = ++jalan.current; if (lagu >= 0) { stop(); return setLagu(-1); } setLagu(0); if (!(await say(T('lagu')))) return me === jalan.current && setLagu(-1); for (let i = 0; i < 26; i++) { if (me !== jalan.current) return; setLagu(i); if (!(await say('nama:' + ABJAD[i], 60))) break; } if (me === jalan.current) setLagu(-1); };
  const buka = x => { jalan.current++; setLagu(-1); stop(); setL(x); };
  if (l) return <Huruf key={l} l={l} soal={soal(l)} onHasil={onHasil} onDone={() => tandai(l)} onNext={() => { const i = ABJAD.indexOf(l), n = ABJAD.slice(i + 1).concat(ABJAD).find(x => x !== l && !kenal.includes(x)); setL(n || null); }} adaLagi={ABJAD.some(x => x !== l && !kenal.includes(x))} onClose={() => { stop(); setL(null); }} />;
  return <div className="negeri"><header className="pl-top"><button className="icbtn" onClick={onClose} aria-label="Kembali"><Icon n="kiri" /></button><h1>Negeri Abjad</h1><Bisu /></header>
    <main><div className="n-atas"><Gambar name={kenal.length === 26 ? 'wawa_lompat' : 'wawa_baca'} /><div><b>{kenal.length} dari 26 huruf</b><i className="bar2"><i style={{ width:kenal.length / 26 * 100 + '%' }} /></i><div className="row"><button className="btn btn-g" onClick={() => buka(kini || acakDari(ABJAD))}><Icon n="main" /> {kini ? `Huruf ${kini.toUpperCase()}` : 'Huruf kejutan'}</button><button className="btn btn-w" onClick={nyanyi}><Icon n="suara" /> {lagu >= 0 ? 'Berhenti' : 'Lagu ABC'}</button></div></div></div>
      <div className="kisi">{ABJAD.map((x, i) => <button key={x} className={`hk h${i % 5}${kenal.includes(x) ? ' sudah' : ''}${kini === x ? ' kini' : ''}${lagu === i ? ' nyala' : ''}`} onClick={() => buka(x)} aria-label={`Huruf ${x}${kenal.includes(x) ? ', sudah dikenal' : ''}`}><span className="read">{x.toUpperCase()}{x}</span><Art name={LETTER_WORD[x]} label="" />{kenal.includes(x) && <Gambar name="bintang" className="hk-b" />}</button>)}</div></main></div>;
}

const LANGKAH = ['kenal', 'kecil', 'besar', 'tangkap', 'soal'];
function Huruf({ l, soal, onHasil, onDone, onNext, adaLagi, onClose }) {
  const [k, setK] = useState(0), [ok, setOk] = useState(false), [sentuh, setSentuh] = useState([]), [tamat, setTamat] = useState(false), L = LANGKAH[k], B = l.toUpperCase(), mulai = useRef(new Date().toISOString()), hidup = useRef(true);
  const kata = useMemo(() => [LETTER_WORD[l], ...shuffle(Object.keys(VOCAB).filter(w => w[0] === l && w !== LETTER_WORD[l])).slice(0, 2)], [l]), lain = useMemo(() => shuffle(ABJAD.filter(x => x !== l)).slice(0, 6), [l]);
  const ucap = { kenal:[T('kenal'), 'nama:' + l, ...phonics(l), 'kata:' + LETTER_WORD[l]], kecil:[T('kecil'), 'nama:' + l], besar:[T('besar'), 'nama:' + l], tangkap:[T('tangkap'), 'nama:' + l], soal:[T('mana'), 'nama:' + l] }[L];
  useEffect(() => { hidup.current = true; preload(kata.map(w => 'kata:' + w)); return () => { hidup.current = false; stop(); }; }, []);
  useEffect(() => { if (!tamat) say(ucap); }, [k]);
  const lanjut = () => { sfx.tap(); setOk(false); setK(k + 1); };
  const beres = async () => { setTamat(true); onDone(); sfx.selesai(); if (!(await say('umpan:benar-' + (1 + Math.floor(Math.random() * 8))))) return; if (hidup.current) say('huruf:' + l); };
  const jawab = useRef([]), [salah, setSalah] = useState([]), pilih = v => { if (ok || salah.includes(v)) return; const benar = v === l; jawab.current.push({ cid:uid(), q:soal?.id, given:v, correct:benar, attempt:jawab.current.length + 1, item:l, ms:0, hinted:false, at:new Date().toISOString() }); if (!benar) { sfx.salah(); setSalah([...salah, v]); say(['umpan:salah-1', 'nama:' + l]); return; } setOk(true); if (soal) onHasil({ id:uid(), activity_id:null, started_at:mulai.current, finished_at:new Date().toISOString(), answers:jawab.current }); beres(); };
  const opsi = useMemo(() => shuffle(soal ? soal.opts.map(o => o.v) : [l, ...lain.slice(0, 2)]), [l]);
  const JUDUL = { kenal:'Sentuh huruf dan gambarnya', kecil:'Tebalkan huruf kecil', besar:'Tebalkan huruf besar', tangkap:'Tangkap huruf ini', soal:'Mana huruf ini?' }[L];
  if (tamat) return <div className="player done"><Confetti /><div className="pesta"><Gambar name="wawa_lompat" className="pw" /><span className="hbesar read">{B}{l}</span><Gambar name="bintang" className="pk" /></div><h1>Kamu kenal huruf {B}!</h1><p className="n-kata read"><mark>{l}</mark>{LETTER_WORD[l].slice(1)}</p><Art name={LETTER_WORD[l]} utuh size={110} />
    <button className="btn btn-big btn-g utama" onClick={() => adaLagi ? onNext() : onClose()}>{adaLagi ? 'Huruf berikutnya' : 'Selesai'}</button><button className="linkbtn" onClick={onClose}>Lihat semua huruf</button></div>;
  return <div className="player duo huruf"><header className="pl-top"><button className="icbtn" onClick={onClose} aria-label="Tutup"><Icon n="silang" /></button><div className="cells bar1" role="progressbar" aria-label="Kemajuan" aria-valuemin="0" aria-valuemax="5" aria-valuenow={k}><i style={{ width:`max(18px, ${k / 5 * 100}%)` }} /></div><Bisu /></header>
    <main key={k} className={'l-' + L}><button className="h-judul" onClick={() => say(ucap)}><Icon n="suara" /><b>{JUDUL}</b>{L === 'tangkap' && <span className="read">{l}</span>}</button>
      {L === 'kenal' && <><button className="hbesar read" onClick={() => { setSentuh(s => [...new Set([...s, l])]); say(['nama:' + l, ...phonics(l)]); }} aria-label={'Dengar huruf ' + l}>{B}{l}</button><div className="hkata">{kata.map(w => <button key={w} className={sentuh.includes(w) ? 'ya' : ''} onClick={() => { setSentuh(s => [...new Set([...s, w])]); say('kata:' + w); }}><Art name={w} label="" utuh /><span className="read"><mark>{l}</mark>{w.slice(1)}</span></button>)}</div></>}
      {(L === 'kecil' || L === 'besar') && <Tebal huruf={L === 'kecil' ? l : B} onDone={() => { setOk(true); say(['umpan:benar-2', 'nama:' + l]); }} />}
      {L === 'tangkap' && <Tangkap target={l} lain={lain} suara={'nama:' + l} onDone={() => { setOk(true); say('umpan:benar-6'); }} />}
      {L === 'soal' && <><button type="button" className="listen" onClick={() => say(ucap)} aria-label="Putar suara"><Icon n="suara" /><i /><i /></button><div className="opts opts-txt opts-kecil" style={{ '--n':opsi.length }}>{opsi.map(v => <button key={v} className={`opt ${salah.includes(v) ? 'no' : ''} ${ok && v === l ? 'yes' : ''}`} onClick={() => pilih(v)} aria-label={v}><span className="read ot-xl">{v}</span></button>)}</div></>}
    </main>
    {L !== 'soal' && <footer className="aksi">{L === 'kenal' ? <button className="btn btn-big btn-g utama" disabled={kata.some(w => !sentuh.includes(w))} onClick={lanjut}>{kata.some(w => !sentuh.includes(w)) ? `Sentuh ${kata.filter(w => !sentuh.includes(w)).length} gambar lagi` : 'Lanjut'}</button> : ok ? <button className="btn btn-big btn-g utama" onClick={lanjut}>Lanjut</button> : <><p>{L === 'tangkap' ? 'Sentuh hurufnya saat melayang' : 'Ikuti titik dengan jarimu'}</p><button className="linkbtn" onClick={lanjut}>Lewati</button></>}</footer>}</div>;
}
