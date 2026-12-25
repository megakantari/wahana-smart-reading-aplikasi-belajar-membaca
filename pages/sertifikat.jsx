// Sertifikat A4 mendatar siap cetak.
import React, { useEffect } from 'react'; import { boot } from './boot.jsx'; import './cetak.css'; import { Load, useLoad } from '../client/src/ui.jsx'; import { Wawa } from '../client/src/art.jsx'; import { fmt } from '../client/src/api.js'; import { PHASES } from '../shared/vocab.js';
const q = new URLSearchParams(location.search), sid = Number(q.get('siswa')) || 0, fase = Number(q.get('fase')) || 0;
function Sertifikat() {
  const d = useLoad(`/students/${sid}/certificate?fase=${fase}`); useEffect(() => { if (d.data) document.title = 'Sertifikat ' + d.data.name; }, [d.data]);
  return <Load of={d}>{s => { const p = PHASES[s.fase - 1]; return <><style>{'@page{size:A4 landscape;margin:0}'}</style><div className="alat"><button className="btn btn-y" onClick={() => print()}>Cetak atau simpan PDF</button><span>Aktifkan “Grafis latar belakang” agar warnanya ikut tercetak.</span></div>
    <article className="piagam"><i className="s1" /><i className="s2" /><i className="s3" /><i className="s4" /><div><Wawa size={110} /><p className="org">SERTIFIKAT {s.org.toUpperCase()}</p><h1>{p ? 'Penghargaan Tahap' : 'Petualangan Membaca 32 Hari'}</h1><p className="redup">diberikan dengan bangga kepada</p><h2>{s.name}</h2><p className="isi">{p ? <>yang telah menuntaskan {p.land}:<br />{p.goal}.</> : <>yang telah menuntaskan seluruh petualangan membaca,<br />dari mengenal huruf sampai memahami cerita.</>}</p><p><b>{fmt(s.at, { day:'numeric', month:'long', year:'numeric' })}</b></p><p className="ttd">Pengelola {s.org}</p></div></article></>; }}</Load>;
}
boot({ roles:['admin', 'tutor', 'parent', 'student'], view:Sertifikat });
