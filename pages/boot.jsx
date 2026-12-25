// Dipakai semua halaman versi GitHub Pages: memeriksa sesi, mengarahkan ke halaman sesuai peran, dan memasang mode offline.
import React, { useCallback, useEffect, useState } from 'react'; import { createRoot } from 'react-dom/client'; import { HashRouter, useLocation } from 'react-router-dom';
import { cached, clearPrivate, onAuth, post } from '../client/src/api.js'; import { configure, stop } from '../client/src/audio.js'; import { Logo, Wawa } from '../client/src/art.jsx'; import { UIProvider } from '../client/src/ui.jsx'; import { ChangePw, Login, Gate } from '../client/src/gate.jsx';
import { PAGES, configured, hasToken, pageOf } from '../client/src/transport/gas.js';
const HOME = { admin:'/admin', tutor:'/tutor', parent:'/ortu', student:'/main' }, INGAT = 'wsr-me', here = () => location.pathname.split('/').pop() || 'index.html';
const ke = (page, hash = '') => { location.href = page + hash; };
const ingatan = () => { try { return hasToken() ? JSON.parse(sessionStorage.getItem(INGAT)) || undefined : undefined; } catch { return undefined; } };
const Tunggu = () => <div className="splash" role="status" aria-label="Memuat"><Wawa size={140} mood="terbang" /><Logo size={48} /></div>;
// Tautan ke halaman lain (misalnya dari notifikasi) berpindah berkas; tautan di halaman yang sama cukup mengganti #alamat.
function Jaga({ home, children }) { const l = useLocation(), t = l.pathname === '/' ? home : null, p = pageOf(l.pathname); useEffect(() => { if (t) location.replace('#' + t); else if (p !== here() && p !== 'index.html') ke(p, '#' + l.pathname + l.search); }, [l.pathname]); return t || (p !== here() && p !== 'index.html') ? <Tunggu /> : children; }
function App({ roles, view:View, router }) {
  const [me, setMeRaw] = useState(ingatan), setMe = m => { if (m && typeof m === 'object') sessionStorage.setItem(INGAT, JSON.stringify(m)); else if (!m) sessionStorage.removeItem(INGAT); setMeRaw(m); };
  const refresh = useCallback(async () => { try { if (localStorage.getItem('wsr-out')) { await post('/logout'); localStorage.removeItem('wsr-out'); } if (!hasToken()) return setMe(null); const m = await cached('/me'); if (m.offline && m.role !== 'student') throw Object.assign(new Error(), { status:0 }); configure(m.settings); setMe(m); } catch (e) { if (e.status === 401) { clearPrivate(); setMe(null); } else setMeRaw(x => x && typeof x === 'object' ? x : 'offline'); } }, []);
  useEffect(() => { if (me?.settings) configure(me.settings); refresh(); return onAuth(() => { clearPrivate(); setMe(null); }); }, []);
  const enter = async m => { await clearPrivate(); localStorage.removeItem('wsr-out'); configure(m.settings); setMe(m); if (!m.must_change) ke(PAGES[m.role], '#' + HOME[m.role]); }, logout = async () => { stop(); await post('/logout').catch(() => localStorage.setItem('wsr-out', '1')); await clearPrivate(); setMe(null); };
  const ok = me && typeof me === 'object', salah = ok && !me.must_change && !roles?.includes(me.role), keluar = me === null && !!roles;
  useEffect(() => { if (keluar) location.replace('index.html'); else if (salah) location.replace(PAGES[me.role] + '#' + HOME[me.role]); else if (ok && me.must_change && roles) location.replace('index.html'); }, [keluar, salah, ok && me.must_change]);
  if (!configured()) return <Gate><h1>Satu langkah lagi</h1><p>Aplikasi belum terhubung ke server. Buka berkas <b>config.js</b> di GitHub, lalu tempel alamat Web App dari Google Apps Script yang berakhiran <b>/exec</b>.</p></Gate>;
  if (me === 'offline') return <div className="splash"><Wawa size={140} /><p>Belum tersambung ke server.</p><button className="btn btn-w" onClick={refresh}>Coba lagi</button></div>;
  if (me === undefined || keluar || salah) return <Tunggu />; if (me === null) return <Login onIn={enter} />;
  if (me.must_change) return roles ? <Tunggu /> : <ChangePw me={me} done={() => enter({ ...me, must_change:false })} logout={logout} />;
  const p = { me, logout, refresh, enter }; return router ? <HashRouter><Jaga home={HOME[me.role]}><View {...p} /></Jaga></HashRouter> : <View {...p} />;
}
export function boot(o = {}) { createRoot(document.getElementById('root')).render(<UIProvider><App {...o} /></UIProvider>); if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('./sw.js'); }
