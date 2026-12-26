// Kendali suara yang dipakai bersama: bisu, siapa yang sedang bicara, dan panel pengaturan.
import React, { useEffect, useState } from 'react';
import { conf, configure, onConf, onSpeak, say, sfx, toggleMute, NARRATOR } from './audio.js'; import { Art, Wawa } from './art.jsx'; import { Icon } from './ui.jsx';
export const useConf = () => { const [c, set] = useState(() => ({ ...conf })); useEffect(() => onConf(set), []); return c; };
export function Bisu({ className = 'icbtn' }) { const { mute } = useConf(); return <button type="button" className={className + ' bisu' + (mute ? ' on' : '')} aria-pressed={mute} aria-label={mute ? 'Nyalakan suara' : 'Matikan suara'} onClick={toggleMute}><Icon n={mute ? 'bisu' : 'suara'} /></button>; }
// Tokoh yang sedang berbicara muncul dan bergerak; selain itu Wawa menemani.
export function Bicara({ mood, size = 64 }) { const [v, setV] = useState(null); useEffect(() => onSpeak(x => setV(x?.voice || null)), []); const n = v && v !== 'wawa'; return <span className={'bicara' + (v ? ' on' : '')}>{n ? <Art name={'kak_' + v} size={size} label={NARRATOR[v] + ' berbicara'} /> : <Wawa size={size} mood={v ? 'senang' : mood} />}{v && <i aria-hidden="true"><b /><b /><b /></i>}</span>; }
const Geser = ({ label, value, onChange, onEnd }) => <label className="range"><span>{label}</span><input type="range" min="0" max="1" step=".1" value={value} onChange={e => onChange(+e.target.value)} onPointerUp={onEnd} onKeyUp={onEnd} /><b>{Math.round(value * 100)}%</b></label>;
export function AudioControls({ value, onChange }) {
  const c = useConf(), set = (o, contoh) => { onChange({ ...value, ...o }); configure(o); contoh?.(); }, bicara = () => say('teks:Halo, aku temanmu. Yuk, membaca bersamaku!');
  return <div className="audioset"><div className="voices" role="radiogroup" aria-label="Pilih suara">{['lala', 'bimo'].map(v => <button type="button" role="radio" aria-checked={value.voice === v} key={v} className={'voice' + (value.voice === v ? ' on' : '')} onClick={() => set({ voice:v }, bicara)}><Art name={'kak_' + v} size={84} label="" /><b>{NARRATOR[v]}</b></button>)}</div>
    <Geser label="Suara bicara" value={value.volume} onChange={v => set({ volume:v })} onEnd={bicara} />
    <Geser label="Efek suara" value={c.sfx ? c.sfxVolume : 0} onChange={v => set({ sfxVolume:v, sfx:v > 0 })} onEnd={() => sfx.benar()} />
    <div className="seg" role="radiogroup" aria-label="Kecepatan suara">{[[.75, 'Pelan'], [1, 'Biasa'], [1.2, 'Cepat']].map(([v, l]) => <button type="button" role="radio" aria-checked={value.speed === v} key={v} className={value.speed === v ? 'on' : ''} onClick={() => set({ speed:v }, bicara)}>{l}</button>)}</div>
    <label className="check"><input type="checkbox" checked={c.mute} onChange={toggleMute} /><span>Matikan semua suara di perangkat ini</span></label></div>;
}
