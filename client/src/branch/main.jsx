import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Safe from '../shared/Safe.jsx';
import Ink from '../shared/Ink.jsx';
import { startMotion } from '../shared/motion.js';
import * as D from '../shared/dates.js';
import { api, Provider, Ico, errText, Dialog, Txt } from './ui.jsx';
import { Receive, Store } from './goods.jsx';
import Sell from './sell.jsx';
import TwoFactor from './twofa.jsx';
import { Bidders, Buyers, Complaints, Office, Report, Sales, Team, Today, jobs } from './work.jsx';

const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } } };
const Lang = ({ lang, setLang }) => <div className="lang" role="group" aria-label="Language">{[['am', 'አማርኛ'], ['en', 'English']].map(([k, l]) => <button key={k} type="button" aria-pressed={lang === k} onClick={() => setLang(k)}>{l}</button>)}</div>;

function Login({ t, lang, setLang, onDone }) {
  const [u, setU] = useState(''), [p, setP] = useState(''), [code, setCode] = useState(''), [needCode, setNeed] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { const r = await api.post('/api/login', { identifier: u.trim(), password: p, code: needCode ? code.replace(/\s/g, '') : undefined }); if (r.user.role === 'admin') location.href = '/admin'; else if (r.user.role !== 'branch') location.href = '/'; else onDone(); } catch (x) { if (x.code === 'need_code') { setNeed(true); setErr(''); } else setErr(errText(x, lang)); } setBusy(false); };
  return <div className="loginwrap"><form className="logincard" onSubmit={go}><div className="lbrand"><span className="logochip"><img src="/logo.png" alt="Chereta" /></span><div><small>{t('Branch workspace', 'የቅርንጫፍ ሥራ ገጽ')}</small></div><span style={{ flex: 1 }} /><Lang lang={lang} setLang={setLang} /></div>
    <label htmlFor="lu">{t('Username', 'የመለያ ስም')}</label><input id="lu" className="inp" autoFocus autoComplete="username" autoCapitalize="none" value={u} onChange={(e) => setU(e.target.value)} /><label htmlFor="lp">{t('Password', 'የይለፍ ቃል')}</label><input id="lp" className="inp" type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
    {needCode ? <><label htmlFor="lc">{t('Code from your authenticator app', 'ከአረጋጋጭ መተግበሪያዎ ኮድ')}</label><input id="lc" className="inp" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></> : null}
    <div className="err" role="alert">{err}</div><button className="btn" disabled={busy || !u || !p || (needCode && code.replace(/\s/g, '').length !== 6)}>{t('Sign in', 'ግባ')}</button><p className="note">{t('Accounts are created by the Commission or by your branch manager.', 'መለያ የሚከፍተው ኮሚሽኑ ወይም የቅርንጫፍ ሥራ አስኪያጅዎ ነው።')}</p></form></div>;
}
function Password({ force, t, lang, close, done }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState('');
  const go = async (e) => { e.preventDefault(); if (b.length < 8) { setErr(errText({ code: 'bad_password' }, lang)); return; } try { await api.post('/api/password', { current: a, next: b }); done(); } catch (x) { setErr(errText(x, lang)); } };
  return <Dialog title={force ? t('Choose your own password', 'የራስዎን የይለፍ ቃል ይምረጡ') : t('Change password', 'የይለፍ ቃል ቀይር')} lock={force}><form onSubmit={go}><Txt id="pa" type="password" label={t('Current password', 'የአሁኑ የይለፍ ቃል')} v={a} set={setA} /><Txt id="pb" type="password" label={t('New password (8 or more characters)', 'አዲስ የይለፍ ቃል (8 ወይም ከዚያ በላይ)')} v={b} set={setB} /><div className="fe" role="alert">{err}</div><div className="mbtns">{force ? null : <button type="button" className="btn ghost" onClick={close}>{t('Back', 'ተመለስ')}</button>}<button className="btn">{t('Save', 'መዝግብ')}</button></div></form></Dialog>;
}

function Shell({ w, reload, lang, setLang, t, onLogout }) {
  const parse = () => { const [tab, id] = location.hash.slice(1).split('/'); return { tab: tab || 'today', id: id ? decodeURIComponent(id) : '' }; };
  const [at, setAt] = useState(parse), [dlg, setDlg] = useState(null), [side, setSide] = useState(false), [ts, setTs] = useState({ m: '', on: false }), tt = useRef();
  useEffect(() => { const h = () => setAt(parse()); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h); }, []);
  const toast = useCallback((m, bad) => { setTs({ m, bad, on: true }); clearTimeout(tt.current); tt.current = setTimeout(() => setTs((s) => ({ ...s, on: false })), 3200); }, []);
  const go = useCallback((tab, id) => { setDlg(null); setSide(false); location.hash = tab + (id ? '/' + encodeURIComponent(id) : ''); window.scrollTo(0, 0); }, []);
  const open = useCallback((el) => setDlg(el), []), close = useCallback(() => setDlg(null), []);
  const act = useCallback(async (fn, msg) => { try { await fn(); await reload(); toast(msg || t('Saved', 'ተመዝግቧል')); } catch (e) { toast(errText(e, lang), true); } }, [lang, reload, t, toast]);
  const duty = w.me.duty, can = useCallback((...d) => duty === 'manager' || d.includes(duty), [duty]);
  const ctx = useMemo(() => ({ w, t, lang, go, open, close, toast, act, reload, can, day: (x, wk) => D.day(x, lang, wk), dayTime: (x, wk) => D.dayTime(x, lang, wk), left: (x) => D.left(x, w.now, lang) }), [w, t, lang, go, open, close, toast, act, reload, can]);
  const J = jobs(w, t, can), cnt = (k) => J.filter((j) => j.tab === k).reduce((s, j) => s + j.n, 0);
  const NAV = [['today', t('Today', 'ዛሬ')], ['store', t('Warehouse', 'መጋዘን')], can('sales') && ['sales', t('Sales', 'ሽያጭ')], can('sales') && ['bidders', t('Bidders', 'ተጫራቾች')], ['buyers', t('Buyers', 'ገዢዎች')], can('sales') && ['complaints', t('Complaints', 'ቅሬታዎች')], ['report', t('Reports', 'ሪፖርት')], can() && ['team', t('Staff', 'ሠራተኞች')], can() && ['office', t('Office details', 'የቢሮ መረጃ')]].filter(Boolean);
  const title = { receive: t('Receive goods', 'ዕቃ ተረከብ'), edit: t('Edit goods', 'ዕቃ አስተካክል'), sell: t('Sell goods', 'ዕቃ ሽጥ') }[at.tab] || (NAV.find((n) => n[0] === at.tab) || NAV[0])[1];
  const pages = { today: <Today />, store: <Store id={at.id} />, receive: <Receive />, edit: <Receive g={w.goods.find((g) => g.id === Number(at.id))} />, sell: <Sell id={at.id} />, sales: <Sales id={at.id} />, bidders: <Bidders />, buyers: <Buyers />, complaints: <Complaints />, report: <Report />, team: can() ? <Team /> : null, office: can() ? <Office /> : null };
  const pw = (force) => setDlg(<Password force={force} t={t} lang={lang} close={close} done={() => { close(); toast(t('Password changed', 'የይለፍ ቃል ተቀይሯል')); reload(); }} />);
  useEffect(() => { if (w.me.mustChange) pw(true); }, [w.me.mustChange]); // eslint-disable-line
  const out = () => api.post('/api/logout').finally(onLogout), foot = <><button className="lnk" onClick={() => setDlg(<Dialog title=""><TwoFactor t={t} lang={lang} enabled={!!w.me.totp} onCancel={close} onDone={(m) => { close(); toast(m); reload(); }} /></Dialog>)}>{t('Two-step sign-in', 'ባለ ሁለት ደረጃ መግቢያ')}</button><button className="lnk" onClick={() => pw(false)}>{t('Change password', 'የይለፍ ቃል ቀይር')}</button><a className="lnk" href="/" target="_blank" rel="noreferrer">{t('Open public site', 'የሕዝብ ገጹን ክፈት')}</a><button className="lnk" onClick={out}>{t('Sign out', 'ውጣ')}</button></>;
  const total = J.reduce((s, j) => s + (j.red ? j.n : 0), 0);
  return (
    <Provider value={ctx}>
      <div id="app">
        <aside className={'side' + (side ? ' open' : '')}><div className="lbrand"><span className="logochip"><img src={w.org && w.org.logo ? '/api/logo/' + w.org.id + '?v=' + w.org.logo : '/logo.png'} alt={w.me.orgName} /></span><div><small>{w.me.orgName}</small></div></div><nav>{NAV.map(([k, l]) => <button key={k} aria-current={k === at.tab ? 'page' : undefined} onClick={() => go(k)}>{l}{cnt(k) ? <em>{cnt(k)}</em> : null}</button>)}<Ink /></nav><div className="who"><b>{w.me.name}</b>{foot}</div></aside>
        {side ? <div className="scrim" onClick={() => setSide(false)} /> : null}
        <div className="mainc"><header className="mtop"><button className="burger" aria-label={t('Menu', 'ማውጫ')} aria-expanded={side} onClick={() => setSide(!side)}>&#9776;{total ? <em>{total}</em> : null}</button><h1>{title}</h1><span className="spacer" /><Lang lang={lang} setLang={setLang} /></header>
          <main key={at.tab + at.id}>{pages[at.tab] || <Today />}</main></div>
      </div>
      {dlg}
      <div className={'toast' + (ts.on ? ' show' : '') + (ts.bad ? ' bad' : '')} role="status">{ts.m}</div>
    </Provider>
  );
}

function Root() {
  const [lang, setL] = useState(() => (ls.get('chereta-lang') === 'en' ? 'en' : ls.get('chereta-lang') === 'am' ? 'am' : 'am')), [w, setW] = useState(null), [state, setState] = useState('load');
  const t = useCallback((en, am) => (lang === 'am' ? am : en), [lang]), setLang = (l) => { setL(l); ls.set('chereta-lang', l); };
  const load = useCallback(async () => { try { setW(await api.get('/api/branch/work')); setState('in'); } catch (e) { if (e.code === 'need_2fa') setState('2fa'); else if (e.status === 401 || e.status === 403) setState('out'); else setState((s) => (s === 'in' ? s : 'err')); } }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (state !== 'in') return undefined; let es, soon; if (window.EventSource) { es = new EventSource('/api/events'); es.onmessage = () => { clearTimeout(soon); soon = setTimeout(load, 300); }; } const iv = setInterval(load, 60000); return () => { es && es.close(); clearTimeout(soon); clearInterval(iv); }; }, [state, load]);
  if (state === 'load') return <p className="note" style={{ padding: 24 }}>{t('Loading...', 'በመጫን ላይ...')}</p>;
  if (state === 'err') return <div className="loginwrap"><div className="logincard"><p>{t('The server does not answer. Check the connection.', 'ሲስተሙ አልመለሰም። ግንኙነቱን ያረጋግጡ።')}</p><button className="btn" onClick={load}>{t('Try again', 'እንደገና ሞክር')}</button></div></div>;
  if (state === '2fa') return <div className="loginwrap"><div className="logincard"><TwoFactor t={t} lang={lang} forced onDone={load} /></div></div>;
  if (state === 'out') return <Login t={t} lang={lang} setLang={setLang} onDone={load} />;
  return <Shell w={w} reload={load} lang={lang} setLang={setLang} t={t} onLogout={() => { location.hash = ''; setState('out'); }} />;
}
startMotion();
createRoot(document.getElementById('root')).render(<Safe><Root /></Safe>);
