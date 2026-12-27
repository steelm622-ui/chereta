/** @jsxImportSource ./i18n */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Safe from '../shared/Safe.jsx';
import Ink from '../shared/Ink.jsx';
import { startMotion } from '../shared/motion.js';
import { api, Provider, em, FormDialog, F } from './ui.jsx';
import { Dashboard, Branches, Lots, Orders } from './pages1.jsx';
import { T, getLang, setLang } from './i18n/index.js';
import TwoFactor from './twofa.jsx';
import { Warehouse } from './pages3.jsx';
import { Entries, Bidders, Complaints, Posts, Staff, Settings, Audit } from './pages2.jsx';

const NAV = [['dashboard', 'Dashboard', Dashboard], ['branches', 'Branches and organizations', Branches], ['warehouse', 'Warehouses', Warehouse], ['lots', 'Sales notices', Lots], ['orders', 'Winners and payments', Orders], ['entries', 'Bid registrations', Entries], ['bidders', 'Bidders', Bidders], ['complaints', 'Complaints', Complaints], ['posts', 'News and tenders', Posts], ['staff', 'Administrators', Staff], ['settings', 'Settings', Settings], ['audit', 'Activity log', Audit]];
const tabFromHash = () => { const t = location.hash.slice(1); return NAV.some((n) => n[0] === t) ? t : 'dashboard'; };

const Lang = ({ change }) => <div className="lang" role="group" aria-label="Language">{[['am', 'አማርኛ'], ['en', 'English']].map(([k, l]) => <button key={k} type="button" aria-pressed={getLang() === k} onClick={() => { setLang(k); change(k); }}>{l}</button>)}</div>;

function Login({ note, onDone, change }) {
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [code, setCode] = useState(''); const [needCode, setNeed] = useState(false); const [err, setErr] = useState(note || ''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const r = await api.post('/api/login', { identifier: u.trim(), password: p, code: needCode ? code.replace(/\s/g, '') : undefined }); if (r.user.role !== 'admin') { await api.post('/api/logout'); setErr('This page is for Commission administrators only.'); } else onDone(); }
    catch (x) { if (x.code === 'need_code') { setNeed(true); setErr(''); } else setErr(em(x)); }
    setBusy(false);
  };
  return (
    <div className="loginwrap"><form className="logincard" onSubmit={submit}>
      <div className="lbrand"><span className="logochip"><img src="/logo.png" alt="Chereta" /></span><div><b>Admin</b><small>Ethiopian Customs Commission</small></div><span style={{ flex: 1 }} /><Lang change={change} /></div>
      <label htmlFor="lu">Username</label><input id="lu" className="inp" autoFocus autoComplete="username" autoCapitalize="none" value={u} onChange={(e) => setU(e.target.value)} />
      <label htmlFor="lp">Password</label><input id="lp" className="inp" type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
      {needCode ? <><label htmlFor="lc">Code from your authenticator app</label><input id="lc" className="inp" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></> : null}
      <div className="err" role="alert">{err}</div>
      <button className="btn" type="submit" disabled={busy || !u || !p || (needCode && code.replace(/\s/g, '').length !== 6)}>{busy ? 'Signing in...' : 'Sign in'}</button>
    </form></div>
  );
}

function Shell({ me, onLogout, refreshMe, change }) {
  const [tab, setTab] = useState(tabFromHash); const [side, setSide] = useState(false); const [dlg, setDlg] = useState(null); const [toastS, setToastS] = useState({ m: '', bad: false, on: false }); const [tick, setTick] = useState(0); const [top, setTopS] = useState(null); const tt = useRef();
  useEffect(() => { const h = () => setTab(tabFromHash()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  const toast = useCallback((m, bad) => { setToastS({ m: T(String(m)), bad: !!bad, on: true }); clearTimeout(tt.current); tt.current = setTimeout(() => setToastS((s) => ({ ...s, on: false })), 2800); }, []);
  const fail = useCallback((e) => { if (e && e.code === 'need_2fa') return; if (e && (e.status === 401 || e.status === 403)) onLogout(); else toast(em(e), true); }, [onLogout, toast]);
  const open = useCallback((el) => setDlg(el), []); const close = useCallback(() => setDlg(null), []);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const setTop = useCallback((label, fn) => setTopS(label ? { label, fn } : null), []);
  const go = useCallback((t) => { location.hash = t; setSide(false); window.scrollTo(0, 0); }, []);
  const ctx = { me, go, toast, open, close, fail, reload, tick, setTop };
  const cur = NAV.find((n) => n[0] === tab), Page = cur[2];

  const pw = (force) => <FormDialog lock={force} title={force ? 'Choose a new password' : 'Change password'} ok="Save" onSubmit={async () => {
    const cur = document.getElementById('cp1').value, nw = document.getElementById('cp2').value;
    if (nw.length < 8) throw { code: 'bad_password' };
    try { await api.post('/api/password', { current: cur, next: nw }); } catch (e) { if (e.code === 'bad_login' || e.code === 'forbidden') throw { code: 'bad_login' }; throw e; }
    toast('Password changed'); close(); refreshMe();
  }}>
    {force ? <p className="note">This account uses a temporary password. Set your own now.</p> : null}
    <F id="cp1" label="Current password"><input className="inp" id="cp1" type="password" autoFocus autoComplete="current-password" /></F>
    <F id="cp2" label="New password" hint="8 or more characters."><input className="inp" id="cp2" type="password" autoComplete="new-password" /></F>
  </FormDialog>;
  useEffect(() => { if (me.mustChange) setDlg(pw(true)); else if (me.need2fa) setDlg(<TwoFactor forced onDone={(m) => { close(); toast(m); refreshMe(); }} />); }, [me.mustChange, me.need2fa]); // eslint-disable-line

  return (
    <Provider value={ctx}>
      <div id="app">
        <aside className={'side' + (side ? ' open' : '')}>
          <div className="lbrand"><span className="logochip"><img src="/logo.png" alt="Chereta" /></span><div><small>Commission admin</small></div></div>
          <nav>{NAV.map(([k, l]) => <button key={k} aria-current={k === tab ? 'page' : undefined} onClick={() => go(k)}>{l}</button>)}<Ink /></nav>
          <div className="who"><b>{me.name} ({me.username})</b><button className="lnk" onClick={() => setDlg(pw(false))}>Change password</button><button className="lnk" onClick={() => setDlg(<TwoFactor enabled={!!me.totp} onCancel={close} onDone={(m) => { close(); toast(m); refreshMe(); }} />)}>Two-step sign-in</button><button className="lnk" onClick={() => api.post('/api/logout').finally(onLogout)}>Sign out</button><a className="lnk" href="/" target="_blank" rel="noreferrer">Open public site</a></div>
        </aside>
        {side ? <div className="scrim" onClick={() => setSide(false)} /> : null}
        <div className="mainc">
          <header className="mtop"><button className="burger" aria-label="Menu" onClick={() => setSide(!side)}>&#9776;</button><h1>{cur[1]}</h1><span className="spacer" /><Lang change={change} />{top ? <button className="btn sm" onClick={top.fn}>{top.label}</button> : null}</header>
          <main key={tab}><Page /></main>
        </div>
      </div>
      {dlg}
      <div className={'toast' + (toastS.on ? ' show' : '') + (toastS.bad ? ' bad' : '')} role="status">{toastS.m}</div>
    </Provider>
  );
}

function Root() {
  const [st, setSt] = useState({ loading: true, me: null, note: '' });
  const [lang, change] = useState(getLang()); useEffect(() => setLang(getLang()), []);
  const boot = useCallback(() => api.get('/api/state').then((s) => setSt({ loading: false, me: s.me && s.me.role === 'admin' ? s.me : null, note: s.me && s.me.role !== 'admin' ? 'This page is for Commission administrators only.' : '' }), () => setSt({ loading: false, me: null, note: '' })), []);
  useEffect(() => { boot(); }, [boot]);
  if (st.loading) return <p className="note" style={{ padding: 24 }}>Loading...</p>;
  if (!st.me) return <Login key={lang} note={st.note} onDone={boot} change={change} />;
  return <Shell key={lang} change={change} me={st.me} onLogout={() => setSt({ loading: false, me: null, note: '' })} refreshMe={boot} />;
}

startMotion();
createRoot(document.getElementById('root')).render(<Safe><Root /></Safe>);
