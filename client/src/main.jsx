import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react'; import { createRoot } from 'react-dom/client'; import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { cached, clearPrivate, onAuth, post } from './api.js'; import { configure, stop } from './audio.js'; import { Logo, Wawa } from './art.jsx'; import { UIProvider } from './ui.jsx'; import { ChangePw, Login } from './gate.jsx';
const Student = lazy(() => import('./student/Student.jsx')), Admin = lazy(() => import('./admin/Admin.jsx')), Tutor = lazy(() => import('./tutor/Tutor.jsx')), Parent = lazy(() => import('./parent/Parent.jsx'));
const HOME = { admin:'/admin', tutor:'/tutor', parent:'/ortu', student:'/main' };
function App() {
  const [me, setMe] = useState(undefined), nav = useNavigate();
  const refresh = useCallback(async () => { try { if (localStorage.getItem('wsr-out')) { await post('/logout'); localStorage.removeItem('wsr-out'); } const m = await cached('/me'); if (m.offline && m.role !== 'student') throw Object.assign(new Error(), { status:0 }); configure(m.settings); setMe(m); } catch (e) { setMe(e.status === 0 ? 'offline' : null); if (e.status === 401) clearPrivate(); } }, []);
  useEffect(() => { refresh(); return onAuth(() => { clearPrivate(); setMe(null); }); }, []);
  const enter = async m => { await clearPrivate(); configure(m.settings); setMe(m); nav(HOME[m.role], { replace:true }); refresh(); }, logout = async () => { stop(); await post('/logout').catch(() => localStorage.setItem('wsr-out', '1')); await clearPrivate(); setMe(null); nav('/', { replace:true }); };
  if (me === undefined) return <div className="splash"><Wawa size={140} mood="terbang" /><Logo size={48} /></div>;
  if (me === 'offline') return <div className="splash"><Wawa size={140} /><p>Belum tersambung ke internet.</p><button className="btn btn-w" onClick={refresh}>Coba lagi</button></div>;
  if (!me) return <Login onIn={enter} />; if (me.must_change) return <ChangePw me={me} done={refresh} logout={logout} />;
  const p = { me, logout, refresh, enter }, only = (r, el) => me.role === r ? el : <Navigate to={HOME[me.role]} replace />;
  return <Suspense fallback={<div className="splash"><Wawa size={120} mood="terbang" /></div>}><Routes><Route path="/main/*" element={only('student', <Student {...p} />)} /><Route path="/admin/*" element={only('admin', <Admin {...p} />)} /><Route path="/tutor/*" element={only('tutor', <Tutor {...p} />)} /><Route path="/ortu/*" element={only('parent', <Parent {...p} />)} /><Route path="*" element={<Navigate to={HOME[me.role]} replace />} /></Routes></Suspense>;
}
createRoot(document.getElementById('root')).render(<BrowserRouter><UIProvider><App /></UIProvider></BrowserRouter>);
if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js');
