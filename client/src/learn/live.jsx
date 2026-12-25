import React, { useEffect, useRef, useState } from 'react';
import { api, post, uid } from '../api.js'; import QuestionView from './QuestionView.jsx'; import { say, sfx, stop } from '../audio.js'; import { Wawa, Art, Logo } from '../art.jsx'; import { Icon, useLoad } from '../ui.jsx'; import { Confetti } from './Player.jsx';
export function useLive(id) {
  const [st, setSt] = useState(null), [ev, setEv] = useState([]), [end, setEnd] = useState(false), [ok, setOk] = useState(true), [party, setParty] = useState(0);
  useEffect(() => { if (!id) return; const s = new EventSource(`/api/live/${id}/stream`); s.addEventListener('state', e => { setSt(JSON.parse(e.data)); setOk(true); }); s.addEventListener('answer', e => setEv(x => [...x, JSON.parse(e.data)])); s.addEventListener('done', () => { setParty(p => p + 1); }); s.addEventListener('end', () => { setEnd(true); s.close(); }); s.onerror = () => setOk(false); s.onopen = () => setOk(true); return () => s.close(); }, [id]);
  return { st, ev, end, ok, party };
}
export const findAct = (content, id) => content?.days.flatMap(d => d.activities).find(a => a.id === id);
export const liveAnswer = (mid, sid, q, a) => post(`/live/${mid}/answer`, { student_id:sid, answers:[{ cid:uid(), q:q.id, at:new Date().toISOString(), ...a }] });
// Tampilan yang mengikuti kendali tutor. silent: perangkat anak tidak ikut bersuara agar tidak bergema.
export function LiveStage({ live, act, silent, onAnswer, readOnly }) {
  const { st, party } = live, q = act?.questions[st?.q], last = useRef({ play:0, instr:0 }), [show, setShow] = useState(false);
  useEffect(() => { if (!st) return; if (!silent && st.play !== last.current.play && q) say(q.say?.length ? q.say : 'teks:' + act.instruction); if (!silent && st.instr !== last.current.instr && act) say('teks:' + act.instruction); last.current = { play:st.play, instr:st.instr }; }, [st?.play, st?.instr]);
  useEffect(() => { if (!party) return; setShow(true); if (!silent) sfx.hore(); const t = setTimeout(() => setShow(false), 3500); return () => clearTimeout(t); }, [party]);
  useEffect(() => stop, []);
  if (!act || !q) return <div className="intro"><Wawa size={180} mood="terbang" /><h1>Siap belajar bersama?</h1><p>Tunggu tantangan dari tutormu.</p>{show && <Confetti />}</div>;
  return <>{show && <Confetti />}<p className="instr">{act.instruction}</p><QuestionView key={q.id + '-' + st.round} q={q} live quiet={silent} hint={st.hint} reveal={st.reveal} readOnly={readOnly} onAnswer={a => onAnswer?.(q, a)} /></>;
}
export function Projector({ id, content }) {
  const live = useLive(id), m = useLoad(`/live/${id}`), act = findAct(content, live.st?.activity), [on, setOn] = useState(false), turn = m.data?.students.find(s => s.id === live.st?.turn), box = useRef();
  if (live.end) return <div className="projector"><div className="intro"><Wawa size={220} mood="lompat" /><h1>Sampai jumpa di pertemuan berikutnya!</h1></div></div>;
  if (!on) return <div className="projector"><div className="intro"><Logo size={90} /><h1>Mode Proyektor</h1><p>Layar ini mengikuti kendali tutor.</p><button className="btn btn-big btn-g" onClick={() => { setOn(true); document.documentElement.requestFullscreen?.().catch(() => {}); }}><Icon n="layar" /> Tampilkan layar penuh</button></div></div>;
  return <div className="projector" ref={box}><header><Logo size={52} /><b>{act?.title}</b>{turn ? <span className="turn"><Art name={turn.avatar} size={52} label="" /> Giliran {turn.nickname}</span> : <span className="turn">Bersama-sama</span>}</header><main><LiveStage live={live} act={act} readOnly={!turn} onAnswer={(q, a) => turn && liveAnswer(id, turn.id, q, a).catch(() => {})} /></main>{!live.ok && <p className="offbar">Menyambung ulang…</p>}</div>;
}
export function StudentLive({ id, content, onClose }) {
  const live = useLive(id), act = findAct(content, live.st?.activity), mine = !live.st?.turn;
  if (live.end) return <div className="player done"><Wawa size={150} mood="lompat" /><h1>Belajar bersama selesai!</h1><button className="btn btn-big btn-g" onClick={onClose}>Kembali</button></div>;
  return <div className="player"><header className="pl-top"><button className="icbtn" onClick={onClose} aria-label="Keluar"><Icon n="silang" /></button><b className="livetag">Belajar bersama tutor</b></header><main><LiveStage live={live} act={act} silent onAnswer={(q, a) => liveAnswer(id, null, q, a).catch(() => {})} /></main>{!live.ok && <p className="offbar">Menyambung ulang…</p>}</div>;
}
