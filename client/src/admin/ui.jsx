/** @jsxImportSource ./i18n */
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../shared/api.js';
import { day, dayTime } from '../shared/dates.js';
import { T, getLang } from './i18n/index.js';
export { T, getLang };

export const fmt = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
// always Addis Ababa time, whatever the computer is set to
export const dt = (ts) => dayTime(ts, getLang());
export const d0 = (ts) => day(ts, getLang());

const ERR = { need_code: 'Enter the 6-digit code from your authenticator app.', bad_code: 'The code is wrong or expired. Wait for a new one and try again.', need_2fa: 'Two-step sign-in must be turned on first.', need_reason: 'Write the reason.', need_ref: 'Enter the letter or document number.', need_receiver: 'Enter the name of the person receiving the goods.', bad_reference: 'Enter the receipt number.', need_values: 'Enter the CIF value and the duty and tax total.', need_cif: 'Enter the CIF value.', need_basis: 'Choose how the price is set.', need_view: 'Say when and where bidders can see the goods.', need_decision: 'Enter the confiscation decision or certificate number.', need_condition: 'Choose the condition.', bad_group: 'Choose the kind of goods.', bad_open: 'Choose a later opening day.', not_for_sale: 'Currency, precious minerals and heritage items are transferred, not auctioned.', too_early: 'Not possible yet: the legal period is still running.', entry_exists: 'Already registered.', already_decided: 'Already decided.', bad_state: 'Not possible in the current state.', notice_short: 'The notice period is shorter than the legal minimum.', special_limit: 'Above the special sale limit.', bad_branch: 'Choose a branch to post this lot for.', bad_price: 'Enter an initial price above 0.', bad_step: 'Enter a minimum raise above 0 for a live lot.', bad_photo: 'That photo could not be used.', photo_big: 'A photo is too large. Remove it or use a smaller one.', bad_login: 'Wrong username or password.', too_many: 'Too many attempts. Wait a few minutes.', suspended: 'Account suspended.', username_taken: 'That username is already used.', bad_username: 'Username needs 3 to 30 characters (letters, numbers, dot, dash) and at least one letter.', bad_password: 'Password needs 8 or more characters.', bad_name: 'Enter a name (2 or more characters).', bad_title: 'Title is too short.', bad_input: 'Please check the values entered.', has_lots: 'This branch has lots. Suspend it instead of deleting.', forbidden: 'Not allowed.', self: 'You cannot do that to your own account.', not_found: 'Not found.', closed: 'That lot is already closed.', server: 'Something went wrong. Please try again.' };
export const em = (e) => T(errMsg(e));
const errMsg = (e) => (e && ERR[e.code]) || (e && e.message && !e.code ? e.message : 'Error: ' + (e && e.code));

const Ctx = createContext(null);
export const useAdmin = () => useContext(Ctx);
export const Provider = Ctx.Provider;

export function genpw() { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = new Uint32Array(12); crypto.getRandomValues(r); return Array.from(r, (x) => a[x % a.length]).join(''); }
export const slug = (s) => String(s || '').toLowerCase().replace(/\b(customs|branch|port|dry|organization|the|of)\b/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 20);

// Loads data; any 401/403 sends the user back to the login screen.
export function useLoad(fn, deps = []) {
  const { fail } = useAdmin();
  const [s, set] = useState({ data: null, loading: true });
  const run = useCallback(() => { fn().then((data) => set({ data, loading: false }), (e) => { set({ data: null, loading: false, err: e }); fail(e); }); }, deps); // eslint-disable-line
  useEffect(() => { set((x) => ({ ...x, loading: true })); run(); }, [run]);
  return { ...s, reload: run };
}

export const Tag = ({ c, children }) => <span className={'tag' + (c ? ' ' + c : '')}>{children}</span>;
const ST = { awaiting_approval: ['gold', 'Needs approval'], applied: ['ok', 'Applied'], refund_due: ['gold', 'Refund due'], refunded: ['ok', 'Refunded'], forfeited: ['bad', 'Forfeited'], unclaimed: ['bad', 'Not collected'], active: ['ok', 'Active'], open: ['', 'On sale'], sold: ['ok', 'Sold'], paid: ['ok', 'Paid'], collected: ['ok', 'Collected'], suspended: ['bad', 'Suspended'], cancelled: ['bad', 'Cancelled'], unsold: ['bad', 'Unsold'], defaulted: ['bad', 'Did not pay'], returning: ['gold', 'Money to return'], returned: ['ok', 'Money returned'], stored: ['gold', 'In the warehouse'], listed: ['', 'On sale'], moving: ['gold', 'To be handed over'], out: ['ok', 'Left the warehouse'], awaiting_payment: ['gold', 'Awaiting payment'], pending: ['gold', 'Waiting'], approved: ['ok', 'Approved'], rejected: ['bad', 'Rejected'] };
export const St = ({ s }) => { const m = ST[s]; return <Tag c={m ? m[0] : ''}>{m ? m[1] : String(s).replace(/_/g, ' ')}</Tag>; };

export function Tbl({ cols, children, empty, count }) {
  const rows = React.Children.toArray(children);
  if (!rows.length) return <div className="tw"><div className="empty">{empty || 'Nothing here yet.'}</div></div>;
  return <div className="tw"><table><thead><tr>{cols.map((c, i) => <th key={i} className={c[1] ? 'num' : undefined}>{c[0]}</th>)}</tr></thead><tbody>{rows}</tbody></table></div>;
}

// Search box + optional status filter + result count, shared by every long table.
export function Toolbar({ q, setQ, status, setStatus, options, count, noun, placeholder }) {
  return (
    <div className="tbar">
      <input className="inp" type="search" aria-label="Search" placeholder={placeholder || 'Search'} value={q} onChange={(e) => setQ(e.target.value)} />
      {options ? <select className="inp" aria-label="Filter by status" style={{ maxWidth: 190 }} value={status} onChange={(e) => setStatus(e.target.value)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> : null}
      <span className="note">{count} {noun}{(q || (status && status !== 'all')) ? <> · <button type="button" className="lnk-i" onClick={() => { setQ(''); setStatus && setStatus('all'); }}>Clear</button></> : null}</span>
    </div>
  );
}
export const hit = (q, ...parts) => !q || parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());

export const Note = ({ children, style }) => <p className="note" style={{ marginTop: 0, ...style }}>{children}</p>;

export function Modal({ title, onClose, lock, children }) {
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !lock) onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [lock, onClose]);
  return (
    <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget && !lock) onClose(); }}>
      <div className="mbox" role="dialog" aria-modal="true" aria-label={title}><h2>{title}</h2>{children}</div>
    </div>
  );
}

// Form dialog: Enter submits, error stays inside the dialog, button disables while saving.
export function FormDialog({ title, ok, danger, onSubmit, children, lock, wide }) {
  const { close } = useAdmin();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const submit = async (e) => { e && e.preventDefault(); setBusy(true); setErr(''); try { await onSubmit(); } catch (x) { setErr(em(x)); } setBusy(false); };
  return (
    <Modal title={title} onClose={close} lock={lock}>
      <form onSubmit={submit} style={wide ? { minWidth: 0 } : undefined}>
        {children}
        <div className="err" role="alert">{err}</div>
        <div className="mbtns">{lock ? null : <button type="button" className="btn ghost" onClick={close}>Cancel</button>}<button type="submit" className={'btn' + (danger ? ' danger' : '')} disabled={busy}>{busy ? 'Please wait...' : ok}</button></div>
      </form>
    </Modal>
  );
}

export function F({ id, label, hint, children }) {
  return <><label htmlFor={id}>{label}</label>{children}{hint ? <span className="note">{hint}</span> : null}</>;
}

// Dialog with a few text fields: fields = [[key, label, hint]]
export function AskDialog({ title, text, fields, ok, danger, run }) {
  const { toast, close, reload } = useAdmin(); const [f, setF] = useState({});
  return <FormDialog title={title} ok={ok} danger={danger} onSubmit={async () => { await run(f); toast('Saved'); close(); reload(); }}>{text ? <p>{text}</p> : null}{fields.map(([k, label, hint], i) => <F key={k} id={'ad' + k} label={label} hint={hint}><input className="inp" id={'ad' + k} autoFocus={i === 0} value={f[k] || ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></F>)}</FormDialog>;
}

// Shows a username and a one-time password. Copy button, plain wording.
export function Cred({ title, name, user, pw, at = '/branch' }) {
  const { close, toast } = useAdmin();
  const text = (name ? T('Name') + ': ' + name + '\n' : '') + T('Username') + ': ' + user + '\n' + T('Password') + ': ' + pw + '\n' + location.origin + at;
  return (
    <Modal title={title} onClose={close} lock>
      <Note>Give these details to the person. The password is shown only now, so copy it before closing.</Note>
      <pre className="cred">{text}</pre>
      <div className="mbtns"><button className="btn ghost" onClick={() => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Copied'), () => toast('Select the text and copy it', true))}>Copy</button><button className="btn" onClick={close}>Done</button></div>
    </Modal>
  );
}

export function Photos({ photos, setPhotos, shrink, max = 3 }) {
  const [bad, setBad] = useState('');
  const add = async (e) => {
    const fs = Array.from(e.target.files || []).slice(0, max - photos.length); e.target.value = ''; const out = [];
    for (const f of fs) { try { out.push(await shrink(f)); } catch (_) { setBad('One photo could not be used.'); } }
    setPhotos([...photos, ...out]);
  };
  return (
    <div className="phs">
      {photos.map((d, i) => <span className="ph" key={i}><img alt="" src={d} /><button type="button" aria-label="Remove photo" onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>&times;</button></span>)}
      {photos.length < max ? <label className="addph" style={{ margin: 0 }}>+ Photo<input type="file" accept="image/*" multiple hidden onChange={add} /></label> : null}
      {bad ? <span className="note" style={{ color: 'var(--bad)' }}>{bad}</span> : null}
    </div>
  );
}

export const useDebounced = (v, ms = 150) => { const [x, setX] = useState(v); useEffect(() => { const t = setTimeout(() => setX(v), ms); return () => clearTimeout(t); }, [v, ms]); return x; };
export { api };
