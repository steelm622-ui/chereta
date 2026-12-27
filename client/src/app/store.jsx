import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../shared/api.js';
import { lockScroll } from '../shared/motion.js';
import { setDateLang, STR, H, DAY, CAT, fmt, dfmt, toLot, toOrg, lsGet, lsSet, grp, hueOf } from './lib.js';

const AppCtx = createContext(null);
const NowCtx = createContext(Date.now());
export const useApp = () => useContext(AppCtx);
export const useNow = () => useContext(NowCtx); // ticks every second; only small components should read it

const DEFAULT_SETTINGS = { depositPercent: 30, buyerFeePercent: 0, docFee: 400, payInstructions: '', paymentDays: 3, extendDays: 7, pickupDays: 15, complaintDays: 3, noLicenceMax: 100000, specialMax: 300000, minBidders: 2, noticeFirst: 7, noticeRepeat: 5, enforceNotice: true, brandName: 'Chereta', logo: 0, supportPhone: '', supportEmail: '', supportAddress: '' };
const CLIENT = { en: 'Ethiopian Customs Commission', am: 'የኢትዮጵያ ጉምሩክ ኮሚሽን' };

export function AppProvider({ children }) {
  const [lang, setLangS] = useState(() => { const v = lsGet('chereta-lang', /^am/.test(navigator.language || '') ? 'am' : 'en'); return v === 'am' ? 'am' : 'en'; });
  setDateLang(lang);
  const [data, setData] = useState({ settings: DEFAULT_SETTINGS, orgs: [], lots: [], posts: [], me: null, off: 0, loaded: false });
  const [watch, setWatch] = useState(() => { try { return JSON.parse(lsGet('chereta-watch', '{}')) || {}; } catch (_) { return {}; } });
  const [view, setView] = useState({ tab: 'home', mode: 'all', org: 'all', cat: 'all', sort: 'end', q: '' });
  const [sheet, setSheet] = useState(null);       // what is open in the bottom sheet / dialog
  const [drawer, setDrawer] = useState(false);
  const [toastS, setToastS] = useState(null);
  const [stamp, setStamp] = useState(null);
  const [tour, setTour] = useState(false);
  const offRef = useRef(0);
  const seq = useRef(0);

  const clock = useCallback(() => Date.now() + offRef.current, []);

  const load = useCallback(async () => {
    const my = ++seq.current;
    try {
      const st = await api.get('/api/state');
      if (my !== seq.current) return st; // a newer request is on its way
      offRef.current = (st.now || Date.now()) - Date.now();
      setData({ settings: { ...DEFAULT_SETTINGS, ...st.settings }, orgs: (st.orgs || []).map(toOrg), lots: (st.lots || []).map(toLot), posts: st.posts || [], me: st.me, off: offRef.current, loaded: true });
      return st;
    } catch (_) { return null; }
  }, []);

  // first load, realtime updates (server-sent events) with a polling fallback
  useEffect(() => {
    load();
    let es, poll, soon;
    const loadSoon = () => { clearTimeout(soon); soon = setTimeout(load, 200); };
    if (window.EventSource) { es = new EventSource('/api/events'); es.onmessage = loadSoon; es.onopen = loadSoon; } else poll = setInterval(load, 10000);
    const slow = setInterval(load, 30000);
    const vis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', vis);
    return () => { if (es) es.close(); clearInterval(poll); clearInterval(slow); clearTimeout(soon); document.removeEventListener('visibilitychange', vis); };
  }, [load]);

  const setLang = useCallback((l) => { setLangS(l); lsSet('chereta-lang', l); }, []);
  const { settings, me } = data;
  const tr = useCallback((k, vars) => {
    let v = STR[lang][k]; if (v === undefined) v = STR.en[k]; if (v === undefined) v = k;
    v = v.replace('{dep}', settings.depositPercent).replace('{fee}', settings.buyerFeePercent);
    if (vars) for (const [a, b] of Object.entries(vars)) v = v.split('{' + a + '}').join(b);
    return v;
  }, [lang, settings.depositPercent, settings.buyerFeePercent]);

  const errMsg = useCallback((e) => {
    const c = (e && e.code) || 'server', k = 'e_' + c;
    let m = STR[lang][k] || STR.en[k] || tr('e_server');
    const d = (e && e.data) || {};
    if (c === 'low_bid' && d.min) m += ' ' + fmt(d.min) + ' ETB';
    if (c === 'notice_short' && d.min) m += ' ' + d.min;
    if (c === 'special_limit' && d.max) m += ' ' + fmt(d.max) + ' ETB';
    return m;
  }, [lang, tr]);

  const toast = useCallback((msg, bad) => { const id = Date.now() + Math.random(); setToastS({ msg, bad: !!bad, id }); setTimeout(() => setToastS((t) => (t && t.id === id ? null : t)), 2800); }, []);
  const showStamp = useCallback((ref, n) => { const id = Date.now(); setStamp({ ref, n, id }); setTimeout(() => setStamp((s) => (s && s.id === id ? null : s)), 1800); }, []);

  const toggleWatch = useCallback((id) => {
    setWatch((w) => { const n = { ...w }; const on = !n[id]; if (on) n[id] = 1; else delete n[id]; lsSet('chereta-watch', JSON.stringify(n)); toast(on ? tr('w_on') : tr('w_off')); return n; });
  }, [toast, tr]);

  const orgMap = useMemo(() => { const m = {}; for (const o of data.orgs) m[o.id] = o; return m; }, [data.orgs]);
  const lotMap = useMemo(() => { const m = {}; for (const l of data.lots) m[l.id] = l; return m; }, [data.lots]);
  const bids = useMemo(() => { const b = {}; for (const l of data.lots) if (l.myBid) b[l.id] = l.myBid; return b; }, [data.lots]);
  const role = me ? me.role : null;

  const closeSheet = useCallback(() => setSheet(null), []);
  const openLot = useCallback((id) => { setDrawer(false); setSheet({ type: 'lot', id }); }, []);
  const openPanel = useCallback((type, extra) => { setDrawer(false); setSheet({ type, ...(extra || {}) }); }, []);
  const openAuth = useCallback((mode, note, after) => { setDrawer(false); setSheet({ type: 'auth', mode: mode || 'in', note: note || '', after: after || null }); }, []);
  const goTab = useCallback((tab, patch) => { setDrawer(false); setView((v) => ({ ...v, ...(patch || {}), tab })); window.scrollTo({ top: 0, behavior: 'smooth' }); }, []);
  const patchView = useCallback((p) => setView((v) => ({ ...v, ...p })), []);

  const logout = useCallback(async () => {
    try { await api.post('/api/logout'); } catch (_) { /* ignore */ }
    setSheet(null); setDrawer(false); toast(tr('signed_out')); await load();
  }, [load, toast, tr]);

  // body scroll lock while a sheet or the menu is open
  useEffect(() => { lockScroll(!!(sheet || drawer || tour)); }, [sheet, drawer, tour]);
  useEffect(() => { document.documentElement.lang = lang === 'am' ? 'am' : 'en'; }, [lang]);
  useEffect(() => { document.title = (settings.brandName || 'Chereta') + ' | ' + tr('brand_sub'); }, [settings.brandName, tr]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape' && !tour) { if (drawer) setDrawer(false); else if (sheet) setSheet(null); } };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [drawer, sheet, tour]);

  const isOpen = useCallback((l) => l.status === 'open' && l.end > Date.now() + offRef.current, []);
  const orgName = (l) => (orgMap[l.org] ? orgMap[l.org].name : '');

  const value = {
    lang, setLang, tr, errMsg, data, settings, me, role, orgs: data.orgs, orgMap, lots: data.lots, lotMap, posts: data.posts, bids, watch, toggleWatch,
    view, patchView, goTab, sheet, setSheet, closeSheet, openLot, openPanel, openAuth, drawer, setDrawer, toast, toastS, stamp, showStamp,
    tour, setTour, load, logout, isOpen, orgName, client: CLIENT, clock,
  };
  return <AppCtx.Provider value={value}><Ticker>{children}</Ticker></AppCtx.Provider>;
}

// One shared one-second clock. Only components that call useNow() re-render each second.
function Ticker({ children }) {
  const { clock, lots, load } = useApp();
  const [now, setNow] = useState(clock());
  useEffect(() => { const t = setInterval(() => setNow(clock()), 1000); return () => clearInterval(t); }, [clock]);
  // lots that just ended: ask the server again so the result shows up
  const poked = useRef({});
  useEffect(() => {
    for (const l of lots) if (l.status === 'open' && l.end <= now && !poked.current[l.id]) { poked.current[l.id] = 1; setTimeout(load, 2500); setTimeout(load, 12000); }
  }, [now, lots, load]);
  return <NowCtx.Provider value={now}>{children}</NowCtx.Provider>;
}

export { H, DAY, CAT, dfmt, grp, hueOf };
