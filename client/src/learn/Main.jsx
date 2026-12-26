// Permainan kecil yang dipakai Negeri Abjad dan Dunia Main. Tidak ada kalah: sentuhan keliru hanya memperdengarkan lagi yang dicari.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { say, sfx } from '../audio.js'; import { GAMBAR } from '../art.jsx'; import { GORESAN } from '../../../shared/goresan.js'; import { shuffle, praise } from './QuestionView.jsx'; import { Icon } from '../ui.jsx'; import { MAIN } from '../../../shared/texts.js';
export const T = k => 'teks:' + MAIN[k];
export const Judul = ({ suara, children }) => <button className="h-judul" onClick={() => say(suara)}><Icon n="suara" /><b>{children}</b></button>;
// Putaran: [nomor, lanjut]. Memuji dulu, lalu pindah ke soal berikutnya.
export function usePutaran(n, maju, onDone) { const [i, setI] = useState(0), hidup = useRef(true); useEffect(() => { hidup.current = true; return () => { hidup.current = false; }; }, []); return [i, async (kunci = [], senyap) => { maju((i + 1) / n); if (!senyap) sfx.benar(); await Promise.race([say([...[].concat(kunci), praise()]), new Promise(r => setTimeout(r, 6000))]); if (!hidup.current) return; if (i + 1 < n) setI(i + 1); else onDone(); }]; }


export const acakDari = a => a[Math.floor(Math.random() * a.length)];

/* Menebalkan huruf: jari mengikuti titik; Wawa berada di ujung goresan. */
export function Tebal({ huruf, onDone }) {
  const G = GORESAN[huruf], svg = useRef(), jalur = useRef([]), [ke, setKe] = useState(0), [maju, setMaju] = useState(0), [siap, setSiap] = useState(false), tekan = useRef(false), pos = useRef({ ke:0, maju:0 }), usai = useRef(false);
  useEffect(() => { jalur.current = G.map(d => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); const L = p.getTotalLength(), n = Math.max(2, Math.round(L / 3)); return { L, n, t:Array.from({ length:n + 1 }, (_, i) => { const q = p.getPointAtLength(L * i / n); return [q.x, q.y]; }) }; }); pos.current = { ke:0, maju:0 }; usai.current = false; setKe(0); setMaju(0); setSiap(true); }, [huruf]);
  const gerak = e => {
    if (!tekan.current || usai.current) return; const r = svg.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 100, y = (e.clientY - r.top) / r.height * 130, s = pos.current, J = jalur.current[s.ke]; let m = s.maju;
    for (let k = Math.min(J.n, s.maju + 7); k > s.maju; k--) if (Math.hypot(J.t[k][0] - x, J.t[k][1] - y) < 13) { m = k; break; } if (m === s.maju) return; s.maju = m;
    if (m >= J.n - 1) { if (s.ke + 1 < G.length) { sfx.ding(); s.ke++; s.maju = 0; tekan.current = false; setKe(s.ke); setMaju(0); } else { usai.current = true; setMaju(J.n); setKe(G.length); sfx.bintang(); onDone(); } } else setMaju(m);
  };
  const J = jalur.current[ke], ujung = siap && J ? J.t[maju] : null, arah = siap && J ? J.t[Math.min(J.n, maju + 5)] : null, bin = maju === 0 && ujung && arah && Math.atan2(arah[1] - ujung[1], arah[0] - ujung[0]) * 180 / Math.PI;
  return <svg ref={svg} className={'tebal' + (ke >= G.length ? ' jadi' : '')} viewBox="0 0 100 130" role="img" aria-label={'Tebalkan huruf ' + huruf} onPointerDown={e => { tekan.current = true; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* sentuhan sudah lepas */ } gerak(e); }} onPointerMove={gerak} onPointerUp={() => { tekan.current = false; }} onPointerCancel={() => { tekan.current = false; }}>
    {[15, 47, 95].map((y, i) => <path key={y} d={`M4 ${y}H96`} className={'grs' + (i === 1 ? ' tgh' : '')} />)}
    {G.map((d, i) => <path key={'a' + i} d={d} className="alas" />)}{G.map((d, i) => <path key={'t' + i} d={d} className={'titik' + (i === ke ? ' kini' : '')} />)}
    {siap && G.map((d, i) => i <= ke && jalur.current[i] && <path key={'w' + i} d={d} className="warna" style={{ strokeDasharray:`${i < ke ? 9999 : jalur.current[i].L * maju / jalur.current[i].n} 9999`, opacity:i < ke || maju ? 1 : 0 }} />)}
    {ujung && <g transform={`translate(${ujung[0]} ${ujung[1]})`} className="ujung">{maju === 0 && <path d="M13 0H23M18 -5L24 0L18 5" transform={`rotate(${bin})`} className="panah" />}<circle r="8.500" /><image href={GAMBAR.wawa_senang} x="-8" y="-8" width="16" height="16" /></g>}
  </svg>;
}

/* Benda melayang yang harus ditangkap. jenis: gelembung | ikan. */
const LAJUR = [.02, .27, .52, .76];
export function Tangkap({ target, lain, perlu = 5, jenis = 'gelembung', suara, onDone, lebar }) {
  const kotak = useRef(), el = useRef(new Map()), L = useRef([]), no = useRef(0), dapat = useRef(0), usai = useRef(false), [, ulang] = useState(0), [n, setN] = useState(0), [bad, setBad] = useState(0), pelan = useMemo(() => matchMedia('(prefers-reduced-motion:reduce)').matches ? .55 : 1, []), ikan = jenis === 'ikan';
  useEffect(() => {
    let raf, lalu = performance.now(), tunggu = 0, akhirLajur = -1; const jl = ikan ? 4 : 4;
    const f = t => {
      const dt = Math.min(50, t - lalu); lalu = t; const w = kotak.current?.clientWidth || 300, h = kotak.current?.clientHeight || 300; tunggu -= dt;
      if (tunggu <= 0 && !usai.current && L.current.length < 7) { const ada = L.current.filter(o => o.t === target && !o.kena).length; let j; do j = Math.floor(Math.random() * jl); while (j === akhirLajur); akhirLajur = j; L.current = [...L.current, { id:++no.current, t:ada < 1 || Math.random() < .34 ? target : acakDari(lain), j, p:0, w:Math.floor(Math.random() * 5), kiri:Math.random() < .5 }]; tunggu = (ikan ? 1500 : 1050) / pelan; ulang(x => x + 1); }
      let hapus = false; for (const o of L.current) { o.p += dt / (ikan ? 11500 : 8000) * pelan; if (o.p > 1) { hapus = true; continue; } const e = el.current.get(o.id); if (!e) continue; const lw = e.offsetWidth, lh = e.offsetHeight;
        e.style.transform = ikan ? `translate(${(o.kiri ? o.p : 1 - o.p) * (w + lw) - lw}px, ${o.j * (h - lh) / 3 + Math.sin(o.p * 20) * 5}px)` : `translate(${Math.min(w - lw, LAJUR[o.j] * w) + Math.sin(o.p * 9 + o.id) * 8}px, ${h - o.p * (h + lh)}px)`; e.style.opacity = 1; }
      if (hapus) { L.current = L.current.filter(o => o.p <= 1); ulang(x => x + 1); } raf = requestAnimationFrame(f);
    }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf);
  }, [target]);
  const sentuh = o => {
    if (usai.current || o.kena) return; if (o.t !== target) { sfx.salah(); setBad(o.id); setTimeout(() => setBad(0), 450); say(suara); return; }
    o.kena = 1; sfx.pop(); dapat.current++; setN(dapat.current); setTimeout(() => { L.current = L.current.filter(x => x !== o); ulang(x => x + 1); }, 230); if (dapat.current >= perlu) { usai.current = true; setTimeout(onDone, 350); }
  };
  return <><div className="hitungan" aria-label={`${n} dari ${perlu} tertangkap`}>{Array.from({ length:perlu }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</div>
    <div ref={kotak} className={'arena ' + jenis}>{L.current.map(o => <button type="button" key={o.id} data-t={o.t} ref={e => { e ? el.current.set(o.id, e) : el.current.delete(o.id); }} style={{ opacity:0 }} className={`benda-t w${o.w}${o.kena ? ' kena' : ''}${bad === o.id ? ' no' : ''}${o.kiri ? ' hadap' : ''}${lebar ? ' lebar' : ''}`} onPointerDown={() => sentuh(o)} onClick={e => e.detail === 0 && sentuh(o)}>{ikan && <Ikan />}<span className="read">{o.t}</span></button>)}</div></>;
}
const Ikan = () => <svg viewBox="0 0 120 70" aria-hidden="true"><path d="M92 35L118 12V58Z" fill="currentColor" /><path d="M52 8Q66 -6 78 12Z" fill="currentColor" /><ellipse cx="52" cy="37" rx="48" ry="29" fill="currentColor" /><ellipse cx="52" cy="46" rx="38" ry="17" fill="#fff" opacity=".3" /><circle cx="18" cy="30" r="5.500" fill="#fff" /><circle cx="17" cy="30" r="3" fill="#2d2110" /></svg>;
export { shuffle };
