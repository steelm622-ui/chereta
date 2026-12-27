import { useEffect, useRef } from 'react';
import { useApp, useNow } from './store.jsx';
import Sprite from './Sprite.jsx';
import { Icon, Seg } from './ui.jsx';
import Home from './views/Home.jsx';
import { Browse, ListTab } from './views/Browse.jsx';
import LotSheet from './panels/LotSheet.jsx';
import Auth from './panels/Auth.jsx';
import Account from './panels/Account.jsx';
import Entry from './panels/Entry.jsx';
import { Complaint } from './panels/Complaint.jsx';
import { Info, Support } from './panels/Info.jsx';
import Tour from './Tour.jsx';
import { fmt, logoURL } from './lib.js';
import Ink from '../shared/Ink.jsx';

const TABS = ['home', 'browse', 'watch', 'bids'];

function Header() {
  const { tr, lang, setLang, me, role, view, goTab, setDrawer, openAuth, openPanel, settings, watch, bids } = useApp();
  const w = Object.keys(watch).length, b = Object.keys(bids).length;
  const initials = () => { const p = (me.name || me.username).trim().split(/\s+/); return (p[0][0] + (p[1] ? p[1][0] : '')).toUpperCase(); };
  const nav = (k) => { if (k === 'org') { window.location.href = role === 'admin' ? '/admin' : '/branch'; } else openPanel('info', { k }); };
  return (
    <header className="top">
      <div className="brand">
        {settings.logo ? <img alt="" src={logoURL('site', settings.logo)} style={{ width: 38, height: 38, objectFit: 'cover', flex: 'none', borderRadius: '50%' }} /> : (
          <svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="11" fill="var(--accent)" /><path d="M9 31V19a11 11 0 0 1 22 0v12" fill="none" stroke="var(--cc)" strokeWidth="3.5" strokeLinecap="round" /><path d="M15 31V21a5 5 0 0 1 10 0v10" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></svg>
        )}
        <div><b>{settings.brandName}</b><small>{tr('brand_sub')}</small></div>
      </div>
      <nav className="dnav" id="dnav" aria-label="Site">
        <button type="button" aria-current={view.tab === 'home' ? 'page' : 'false'} onClick={() => goTab('home')}>{tr('t_home')}</button>
        <button type="button" aria-current={view.tab === 'browse' ? 'page' : 'false'} onClick={() => goTab('browse')}>{tr('t_browse')}</button>
        <button type="button" aria-current={view.tab === 'watch' ? 'page' : 'false'} onClick={() => goTab('watch')}><span>{tr('t_watch')}</span><em className={'badge' + (w ? ' on' : '')}>{w}</em></button>
        <button type="button" aria-current={view.tab === 'bids' ? 'page' : 'false'} onClick={() => goTab('bids')}><span>{tr('t_bids')}</span><em className={'badge' + (b ? ' on' : '')}>{b}</em></button>
        <i className="sepv" />
        <button type="button" onClick={() => nav('about')}>{tr('m_about')}</button>
        <button type="button" onClick={() => nav('faq')}>{tr('m_faq')}</button>
        <button type="button" onClick={() => nav('pricing')}>{tr('m_pricing')}</button>
        <button type="button" id="dn-org" className="hl" onClick={() => nav('org')}>{tr(role === 'branch' ? 'm_portal' : role === 'admin' ? 'm_admin' : 'm_org')}</button>
        <Ink />
      </nav>
      <div className="hr">
        <Seg id="langtop" className="two lang-top" options={[['en', 'EN'], ['am', 'አማ']]} value={lang} onChange={setLang} />
        <button type="button" id="signin" className={'signin' + (me ? ' in' : '')} aria-label={me ? tr('signed_as') : undefined} onClick={() => (me ? setDrawer(true) : openAuth('in'))}>{me ? initials() : tr('m_in')}</button>
        <button type="button" className="menu" aria-label="Menu" onClick={() => setDrawer(true)}><Icon name="i-menu" /></button>
      </div>
    </header>
  );
}

function Drawer() {
  const { tr, lang, setLang, me, role, view, drawer, setDrawer, goTab, openAuth, openPanel, setTour, logout } = useApp();
  const items = [['home', 'i-home', 't_home'], ['browse', 'i-grid', 't_browse'], ['watch', 'i-heart', 't_watch'], ['bids', 'i-hammer', 't_bids'], ['about', 'i-info', 'm_about'], ['faq', 'i-help', 'm_faq'], ['pricing', 'i-tag', 'm_pricing'], ['support', 'i-chat', 'm_support'], ['lang'],
    role === 'admin' ? ['admin', 'i-chart', 'm_admin'] : null, role === 'branch' ? ['org', 'i-building', 'm_portal'] : null, !role ? ['org', 'i-building', 'm_org'] : null,
    role ? ['account', 'i-user', 'm_account'] : ['register', 'i-user', 'm_reg'], role ? ['signout', 'i-login', 'm_out'] : ['signin', 'i-login', 'm_in'], ['terms', 'i-doc', 'm_terms'], ['tutorials', 'i-play', 'm_tut'], ['privacy', 'i-shield', 'm_priv']].filter(Boolean);
  const go = (n) => {
    setDrawer(false);
    if (TABS.includes(n)) goTab(n);
    else if (n === 'register') openAuth('reg'); else if (n === 'signin') openAuth('in'); else if (n === 'signout') logout();
    else if (n === 'org') window.location.href = '/branch';
    else if (n === 'admin') window.location.href = '/admin';
    else if (n === 'account') openPanel('account'); else if (n === 'support') openPanel('support'); else if (n === 'tutorials') setTour(true);
    else openPanel('info', { k: n });
  };
  return (
    <>
      <div className={'dscrim' + (drawer ? ' show' : '')} id="dscrim" onClick={() => setDrawer(false)} />
      <aside className={'drawer' + (drawer ? ' open' : '')} id="drawer" aria-hidden={!drawer}>
        <div className="dhead">
          <div style={{ minWidth: 0 }}>{me ? <><b>{me.name || me.username}</b><small>{tr('signed_as')}</small></> : <><b>{tr('guest')}</b><small>{tr('guest_s')}</small></>}</div>
          <button type="button" aria-label={tr('close')} onClick={() => setDrawer(false)}><Icon name="i-close" /></button>
        </div>
        <div className="dlist">
          {items.map((it, i) => it[0] === 'lang' ? (
            <div className="langrow" style={{ '--i': i }} key="lang"><Icon name="i-globe" /><span>{tr('m_lang')}</span><Seg className="two" options={[['en', 'EN'], ['am', 'አማ']]} value={lang} onChange={setLang} /></div>
          ) : (
            <button key={it[0]} type="button" className={'di' + (TABS.includes(it[0]) && view.tab === it[0] ? ' cur' : '')} style={{ '--i': i }} onClick={() => go(it[0])}><Icon name={it[1]} /><span>{tr(it[2])}</span></button>
          ))}
        </div>
      </aside>
    </>
  );
}

function SheetContent({ s }) {
  switch (s.type) {
    case 'lot': return <LotSheet id={s.id} />;
    case 'auth': return <Auth key={s.mode + s.note} mode={s.mode} note={s.note} after={s.after} />;
    case 'account': return <Account />;
    case 'entry': return <Entry key={s.lotId} lotId={s.lotId} />;
    case 'cmp': return <Complaint lotId={s.lotId} />;
    case 'info': return <Info k={s.k} />;
    case 'support': return <Support />;
    default: return null;
  }
}

function Sheet() {
  const { sheet, closeSheet } = useApp();
  const last = useRef(null), el = useRef(null);
  if (sheet) last.current = sheet;
  const shown = sheet || last.current, key = sheet ? sheet.type + (sheet.id || sheet.lotId || sheet.k || '') : '';
  useEffect(() => { if (el.current) el.current.scrollTop = 0; }, [key]);
  useEffect(() => { // drag the grab handle down to close (phones)
    const n = el.current; let y0 = null, dy = 0, t0 = 0, v = 0; const shade = document.getElementById('scrim');
    const down = (e) => { if (!e.target.closest('#grab')) return; y0 = e.clientY; dy = 0; v = 0; t0 = e.timeStamp; n.style.transition = 'none'; shade.style.transition = 'none'; };
    const move = (e) => { if (y0 === null) return; const d = Math.max(0, e.clientY - y0), dt = e.timeStamp - t0; if (dt > 0) v = 0.6 * ((d - dy) / dt) + 0.4 * v; dy = d; t0 = e.timeStamp; n.style.transform = `translate3d(0,${dy}px,0)`; shade.style.opacity = String(Math.max(0, 1 - dy / n.offsetHeight)); };
    const end = () => { if (y0 === null) return; y0 = null; n.style.transition = ''; n.style.transform = ''; shade.style.transition = ''; shade.style.opacity = ''; if (dy > 130 || (v > 0.5 && dy > 24)) closeSheet(); dy = 0; };
    n.addEventListener('pointerdown', down); n.addEventListener('pointermove', move); n.addEventListener('pointerup', end); n.addEventListener('pointercancel', end);
    return () => { n.removeEventListener('pointerdown', down); n.removeEventListener('pointermove', move); n.removeEventListener('pointerup', end); n.removeEventListener('pointercancel', end); };
  }, [closeSheet]);
  return (
    <>
      <div className={'scrim' + (sheet ? ' show' : '')} id="scrim" onClick={closeSheet} />
      <section ref={el} className={'sheet' + (sheet ? ' open' : '')} id="sheet" role="dialog" aria-modal="true" aria-hidden={!sheet}>{shown ? <SheetContent s={shown} /> : null}</section>
    </>
  );
}

function Overlays() {
  const { toastS, stamp, tr } = useApp();
  return (
    <>
      <div className={'toast' + (toastS ? ' show' + (toastS.bad ? ' bad' : '') : '')} id="toast" role="status">{toastS ? <><Icon name={toastS.bad ? 'i-close' : 'i-check'} /><span>{toastS.msg}</span></> : null}</div>
      <div className={'stampwrap' + (stamp ? ' show' : '')} id="stampwrap" key={stamp ? stamp.id : 0}>
        <div className="stamp"><b id="st-a">{tr('done_t')}</b><span id="st-b">{stamp ? stamp.ref : ''}</span></div>
        <div className="cap" id="st-cap">{tr('done_c')}<small>{stamp ? fmt(stamp.n) + ' ETB' : ''}</small></div>
      </div>
    </>
  );
}

function Footer() {
  const { tr, client, lang, settings, openPanel, setTour } = useApp();
  return (
    <footer className="sitefoot">
      <div className="fcols">
        <div className="fbrand"><b>{settings.brandName}</b><p id="fclient">{client[lang]}</p><p className="fsmall">{tr('foot_note')}</p><p className="fsmall"><a href="/branch">{tr('m_org')}</a></p></div>
        <div className="flinks"><h4>{tr('foot_help')}</h4>
          <button type="button" onClick={() => openPanel('info', { k: 'faq' })}>{tr('m_faq')}</button><button type="button" onClick={() => setTour(true)}>{tr('m_tut')}</button><button type="button" onClick={() => openPanel('support')}>{tr('m_support')}</button></div>
        <div className="flinks"><h4>{tr('foot_legal')}</h4>
          <button type="button" onClick={() => openPanel('info', { k: 'terms' })}>{tr('m_terms')}</button><button type="button" onClick={() => openPanel('info', { k: 'privacy' })}>{tr('m_priv')}</button><button type="button" onClick={() => openPanel('info', { k: 'pricing' })}>{tr('m_pricing')}</button></div>
      </div>
      <div className="fbot"><span id="fyear">© {new Date().getFullYear()} {settings.brandName}</span></div>
    </footer>
  );
}

// Shown for the moment before the first data arrives
function Skeleton() {
  return <div aria-hidden="true"><div className="sk skb" /><div className="orgs" style={{ marginTop: 28 }}>{[1, 2, 3, 4].map((i) => <div key={i} className="sk sko" />)}</div></div>;
}

export default function App() {
  const { view, tour, data } = useApp();
  return (
    <>
      <Sprite />
      <div className="wrap">
        <Header />
        <main><div id="view" className="view enter" key={view.tab}>
          {!data.loaded ? <Skeleton /> : view.tab === 'home' ? <Home /> : view.tab === 'browse' ? <Browse /> : <ListTab kind={view.tab} />}
        </div></main>
        <Footer />
      </div>
      <Drawer />
      <Sheet />
      <Overlays />
      {tour ? <Tour /> : null}
    </>
  );
}
