import AM, { PATTERNS } from './am.js';
let lang = 'am'; try { lang = localStorage.getItem('chereta-lang') === 'en' ? 'en' : 'am'; } catch (_) { /* private mode */ }
export const getLang = () => lang;
export const setLang = (l) => { lang = l; document.documentElement.lang = l; try { localStorage.setItem('chereta-lang', l); } catch (_) { /* private mode */ } };
export function T(s) {
  if (lang !== 'am' || !/[A-Za-z]/.test(s)) return s;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), k = m[2]; let v = AM[k];
  if (v === undefined) { const n = []; const g = AM[k.replace(/\d[\d,.]*/g, (x) => { n.push(x); return '#'; })]; if (g !== undefined) v = g.replace(/#/g, () => n.shift()); }
  if (v === undefined) for (const [re, to] of PATTERNS) if (re.test(k)) { v = k.replace(re, to); break; }
  return v === undefined ? s : m[1] + v + m[3];
}
