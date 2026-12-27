// The admin pages are written in plain English. This tiny JSX runtime looks every piece of interface text up in am.js
// when Amharic is chosen, so pages stay readable. Text that is not in the list (names, amounts) is shown as it is.
import * as R from 'react/jsx-runtime';
import { T } from './index.js';
const TEXT = ['placeholder', 'title', 'aria-label', 'label', 'hint', 'ok', 'l', 's', 'noun', 'empty', 'text'];
const kids = (c) => (typeof c === 'string' ? T(c) : Array.isArray(c) ? c.map((x) => (typeof x === 'string' ? T(x) : x)) : c);
function fix(type, p) {
  if (!p) return p; const o = { ...p };
  if (o.children !== undefined) o.children = kids(o.children);
  for (const k of TEXT) if (typeof o[k] === 'string' && !(k === 'l' && type.name === undefined)) o[k] = T(o[k]);
  if (typeof type === 'function') { if (Array.isArray(o.cols)) o.cols = o.cols.map(([a, b]) => [T(a), b]); if (Array.isArray(o.options)) o.options = o.options.map(([v, l]) => [v, T(l)]); if (Array.isArray(o.fields)) o.fields = o.fields.map(([k, l, h]) => [k, T(l), h && T(h)]); }
  return o;
}
export const Fragment = R.Fragment;
export const jsx = (t, p, k) => R.jsx(t, fix(t, p), k);
export const jsxs = (t, p, k) => R.jsxs(t, fix(t, p), k);
