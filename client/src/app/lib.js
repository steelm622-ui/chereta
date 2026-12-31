import T from './strings.json';
import extra from './strings-extra.js';
import ent from './strings-entrance.js';
import { day, dayTime } from '../shared/dates.js';

// Merge the strings added for the simplified flows into the original tables.
export const STR = { en: { ...T.en, ...extra.en, ...ent.en }, am: { ...T.am, ...extra.am, ...ent.am } };

export const H = 3600000;
export const DAY = 86400000;
export const UN = { en: { d: 'd', h: 'h', m: 'm', s: 's' }, am: { d: 'ቀ', h: 'ሰ', m: 'ደ', s: 'ሰከ' } };
export const CAT = {
  parts: { h: 200, icon: 'i-gear' }, power: { h: 45, icon: 'i-power' }, vehicle: { h: 12, icon: 'i-car' }, electronics: { h: 250, icon: 'i-laptop' },
  goods: { h: 160, icon: 'i-box' }, battery: { h: 30, icon: 'i-battery' }, grid: { h: 145, icon: 'i-bolt' }, furniture: { h: 300, icon: 'i-sofa' },
  machinery: { h: 215, icon: 'i-factory' }, houses: { h: 95, icon: 'i-home' }, clothing: { h: 330, icon: 'i-tag' }, food: { h: 95, icon: 'i-box' },
};
export const GROUP = { battery: 'power', grid: 'power' };
export const CATS = ['vehicle', 'electronics', 'machinery', 'furniture', 'clothing', 'parts', 'food', 'goods'];
export const SRCS = ['uncleared', 'seized', 'abandoned'];
export const DUTIES = ['incl', 'buyer'];
export const grp = (l) => GROUP[l.cat] || l.cat;

export const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const pad = (n) => (n < 10 ? '0' + n : '' + n);
export const parts = (ms) => { ms = Math.max(0, ms); const s = Math.floor(ms / 1000); return { d: Math.floor(s / 86400), h: Math.floor(s % 86400 / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 }; };
let LANG = 'en'; export const setDateLang = (l) => { LANG = l; };
export const dfmt = (ts, week) => day(ts, LANG, week === true);
export const dtfmt = (ts) => dayTime(ts, LANG, true);
export const hueOf = (s) => { let h = 0; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; };
export const monoOf = (n) => { const p = String(n).trim().split(/\s+/); return (((p[0] || '?')[0]) + (p[1] ? p[1][0] : ((p[0] || '')[1] || ''))).toUpperCase(); };
export const digits = (v) => Number(String(v || '').replace(/[^\d]/g, '')) || 0;
export const logoURL = (id, v) => '/api/logo/' + encodeURIComponent(id) + '?v=' + v;
export const isTin = (v) => /^\d{10}$/.test(v || '');

export function shortTime(ms, tr, lang) {
  if (ms <= 0) return tr('closed');
  const p = parts(ms), u = UN[lang];
  return p.d ? `${p.d}${u.d} ${p.h}${u.h} ${pad(p.m)}${u.m}` : `${p.h}${u.h} ${pad(p.m)}${u.m} ${pad(p.s)}${u.s}`;
}

export function lsGet(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (_) { return d; } }
export function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } }

// Server lot -> UI lot (strings stay raw: React escapes them when rendering)
export function toLot(d) {
  const photos = []; for (let i = 0; i < (d.photos || 0); i++) photos.push('/api/photo/' + encodeURIComponent(d.id) + '/' + i);
  return {
    id: d.id, org: String(d.orgId), cat: CAT[d.cat] ? d.cat : 'goods', mode: d.mode === 'live' ? 'live' : 'sealed',
    price: Number(d.price) || 0, initial: Number(d.initial) || 0, step: Number(d.step) || 0, bidders: Number(d.bidders) || 0, end: Number(d.end) || 0,
    src: SRCS.includes(d.src) ? d.src : '', ref: d.ref || '', duty: DUTIES.includes(d.duty) ? d.duty : '', title: d.title || '', desc: d.desc || '',
    photos, hist: (d.hist || []).map((h) => ({ who: h.who, amt: Number(h.amt) || 0, mine: !!h.mine })), leader: d.leader || 'other',
    status: d.status || 'open', finalPrice: d.finalPrice || 0, youWon: !!d.youWon, myBid: d.myBid || null, special: !!d.special, repeat: !!d.repeat,
    view: d.view || '', security: Number(d.security) || 0, tie: !!d.tie, tieMine: !!d.tieMine, note: d.note || '',
    noReserve: !!d.noReserve, secPct: d.secPct || 0, created: d.created || 0, openPlace: d.openPlace || '', media: d.media || '', specialReason: d.specialReason || '', code: d.code || '', qty: d.qty || 0, unit: d.unit || '', condition: d.condition || '', spec: d.spec || {},
    need: d.need || {}, approvedAt: d.approvedAt || 0, complainUntil: d.complainUntil || 0, results: d.results || null, winner: d.winner || '',
  };
}

export function toOrg(o) {
  const id = String(o.id);
  return { id, name: o.name, h: hueOf(id), m: monoOf(o.name), kind: o.kind === 'organization' ? 'organization' : 'branch', logo: o.logo || 0, bank: o.bank || '', account: o.account || '', holder: o.holder || '', cpo: o.cpo || '', address: o.address || '', phone: o.phone || '', view: o.view || '' };
}

// Resize a photo in the browser before upload (keeps requests small).
export { shrinkImage } from '../shared/image.js';
import { shrinkImage } from '../shared/image.js';
export const shrinkPhoto = (f) => shrinkImage(f, 900, 'image/jpeg', 0.7);
export const shrinkLogo = (f) => shrinkImage(f, 320, 'image/png');

// Ethiopian mobile number: keep the 9 national digits, show groups of three
export const phoneDigits = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('251')) d = d.slice(3); if (d.startsWith('0')) d = d.slice(1); return d.slice(0, 9); };
export const phoneShow = (v) => phoneDigits(v).replace(/(\d{3})(?=\d)/g, '$1 ');
export const phoneOk = (v) => /^[79]\d{8}$/.test(phoneDigits(v));
