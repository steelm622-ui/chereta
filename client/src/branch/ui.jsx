import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../shared/api.js';
import { lockScroll } from '../shared/motion.js';
import * as D from '../shared/dates.js';
import * as G from '../shared/goods.js';
export { api, G };

const Ctx = createContext(null);
export const Provider = Ctx.Provider;
export const useB = () => useContext(Ctx); // { w (work data), t, lang, go, open, close, toast, act, reload, day, dayTime, left, can }
export const money = G.money, digits = G.digits;

const ERR = {
  need_values: ['Enter the CIF value and the duty and tax total.', 'የCIF ዋጋ እና የቀረጥና ታክስ ድምር ያስገቡ።'], need_fob: ['A second sale also needs the FOB value.', 'ለሁለተኛ ጊዜ ሽያጭ የFOB ዋጋም ያስፈልጋል።'], need_cif: ['Enter the CIF value.', 'የCIF ዋጋ ያስገቡ።'], need_basis: ['Choose how the price is set.', 'የዋጋ አወሳሰን ዘዴ ይምረጡ።'], bad_price: ['Enter an amount above 0.', 'ከ0 በላይ መጠን ያስገቡ።'],
  need_view: ['Say when and where bidders can see the goods.', 'ዕቃው የሚታይበትን ቀን፣ ሰዓትና ቦታ ያስገቡ።'], need_decision: ['Enter the number of the final confiscation decision or certificate.', 'የመጨረሻ የውርስ ውሳኔ ወይም የማረጋገጫ ቁጥር ያስገቡ።'], need_condition: ['Choose the condition of the goods.', 'የዕቃውን ይዞታ ይምረጡ።'], need_special_reason: ['Choose why this is a special sale.', 'የልዩ ሽያጭ ምክንያት ይምረጡ።'], special_price: ['A special sale needs a starting price.', 'ልዩ ሽያጭ የመነሻ ዋጋ ያስፈልገዋል።'],
  special_limit: ['A special sale can be at most {max} ETB.', 'ልዩ ሽያጭ ከ{max} ብር መብለጥ አይችልም።'], notice_short: ['The notice must be out for {min} working days first. Choose a later day.', 'ማስታወቂያው ለ{min} የሥራ ቀናት መውጣት አለበት። ሌላ ቀን ይምረጡ።'], bad_open: ['Choose a working day in the future.', 'ወደፊት ያለ የሥራ ቀን ይምረጡ።'], bad_step: ['Enter the smallest raise.', 'ዝቅተኛውን ጭማሪ ያስገቡ።'],
  on_hold: ['These goods are under a legal hold. Lift the hold first.', 'ዕቃው በሕግ እገዳ ሥር ነው። መጀመሪያ እገዳውን ያንሱ።'], not_for_sale: ['These goods may not be auctioned. Transfer them instead (National Bank or heritage authority).', 'ይህ ዕቃ በጨረታ አይሸጥም። ለብሔራዊ ባንክ ወይም ለሚመለከተው አካል ያስተላልፉ።'], goods_locked: ['These goods are on sale, being transferred or already out.', 'ዕቃው በሽያጭ ላይ፣ በማስተላለፍ ላይ ወይም የወጣ ነው።'], bad_group: ['Choose the kind of goods.', 'የዕቃውን ዓይነት ይምረጡ።'], bad_qty: ['Enter the quantity.', 'ብዛት ያስገቡ።'], bad_owner_tin: ['A TIN has 10 digits.', 'የግብር ከፋይ ቁጥር 10 አሃዝ ነው።'],
  need_code: ['Enter the 6-digit code from your authenticator app.', 'በአረጋጋጭ መተግበሪያዎ ላይ ያለውን ባለ 6 ቁጥር ኮድ ያስገቡ።'], bad_code: ['The code is wrong or expired. Wait for a new one and try again.', 'ኮዱ የተሳሳተ ወይም ጊዜው ያለፈ ነው። አዲስ ኮድ ጠብቀው እንደገና ይሞክሩ።'], need_2fa: ['Two-step sign-in must be turned on first.', 'መጀመሪያ ባለ ሁለት ደረጃ መግቢያውን ማብራት አለብዎት።'],
  manager_only: ['Only the branch manager can do this.', 'ይህን ማድረግ የሚችለው የቅርንጫፍ ሥራ አስኪያጅ ብቻ ነው።'], need_reason: ['Write the reason.', 'ምክንያቱን ይጻፉ።'], need_ref: ['Enter the letter or document number.', 'የደብዳቤ ወይም የሰነድ ቁጥር ያስገቡ።'], need_receiver: ['Enter who receives it.', 'የተረካቢውን ስም ያስገቡ።'], need_witness: ['Enter who is present (regulator or police).', 'የተገኘውን ታዛቢ (ተቆጣጣሪ መ/ቤት ወይም ፖሊስ) ያስገቡ።'], nbe_only: ['Only currency and precious minerals go to the National Bank.', 'ወደ ብሔራዊ ባንክ የሚተላለፈው ገንዘብና የከበረ ማዕድን ብቻ ነው።'],
  too_early: ['Not yet. Possible after {until}.', 'ገና ነው። የሚቻለው ከ{until} በኋላ ነው።'], lapsed: ['The 15 working days have passed. Record it as not collected.', '15 የሥራ ቀናት አልፈዋል። እንዳልተረከበ ይመዝግቡ።'], has_bids: ['Bidders have registered. Ask the Commission to cancel it.', 'ተጫራቾች ተመዝግበዋል። ኮሚሽኑ እንዲሰርዘው ይጠይቁ።'], bad_state: ['This was already done or is no longer possible.', 'ይህ ተከናውኗል ወይም አሁን አይቻልም።'], already_decided: ['Already decided.', 'ውሳኔ ተሰጥቶበታል።'],
  bad_title: ['Write the name of the goods (at least 2 letters).', 'የዕቃውን ስም ይጻፉ (ቢያንስ 2 ፊደል)።'], bad_name: ['Enter a name.', 'ስም ያስገቡ።'], bad_username: ['Username: 3 to 30 letters or numbers in English.', 'የመለያ ስም፦ ከ3 እስከ 30 የእንግሊዝኛ ፊደል ወይም ቁጥር።'], username_taken: ['That username is already used.', 'ይህ የመለያ ስም ተይዟል።'], bad_reference: ['Enter the receipt number.', 'የደረሰኝ ቁጥር ያስገቡ።'], bad_login: ['Wrong username or password.', 'የመለያ ስም ወይም የይለፍ ቃል ተሳስቷል።'], bad_password: ['Use 8 or more characters.', 'ቢያንስ 8 ቁምፊ ይጠቀሙ።'], suspended: ['This account is suspended.', 'ይህ መለያ ታግዷል።'], too_many: ['Too many attempts. Wait a few minutes.', 'ብዙ ሙከራ ተደርጓል። ትንሽ ይጠብቁ።'],
  bad_photo: ['That photo could not be used.', 'ፎቶውን መጠቀም አልተቻለም።'], photo_big: ['The photo is too large.', 'ፎቶው ትልቅ ነው።'], bad_input: ['Please check what you entered.', 'ያስገቡትን ይመልከቱ።'], self: ['You cannot do that to your own account.', 'በራስዎ መለያ ላይ ይህን ማድረግ አይችሉም።'], server: ['Something went wrong. Please try again.', 'ችግር ተፈጥሯል። እንደገና ይሞክሩ።'],
};
export function errText(e, lang) {
  const m = ERR[e && e.code] || ERR.server, d = (e && e.data) || {};
  return m[lang === 'am' ? 1 : 0].replace('{max}', money(d.max)).replace('{min}', d.min).replace('{until}', d.until ? D.day(d.until, lang) : '');
}

const P = { today: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4', store: 'M3 21V9l9-5 9 5v12M7 21v-8h10v8M7 17h10', sale: 'M14 4l6 6M11 7l6 6M15.500 5.500l-6 6M3 21h9M10 11l-6 6', people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 7M22 21c0-3-1-5-4-5.500', more: 'M5 12h.01M12 12h.01M19 12h.01', cash: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v6M18 9v6', plus: 'M12 5v14M5 12h14' };
export const Ico = ({ n }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={P[n]} /></svg>;

export function Fd({ id, label, hint, err, children, style }) {
  return <div style={style}><label htmlFor={id}>{label}</label>{children}{err ? <div className="fe" role="alert">{err}</div> : hint ? <span className="note">{hint}</span> : null}</div>;
}
export const Txt = ({ id, label, hint, err, v, set, ph, max = 120, area, type, mode, auto }) => (
  <Fd id={id} label={label} hint={hint} err={err}>{area ? <textarea className="inp" id={id} maxLength={max} value={v} placeholder={ph} onChange={(e) => set(e.target.value)} /> : <input className={'inp' + (err ? ' bad' : '')} id={id} type={type || 'text'} inputMode={mode} autoComplete="off" autoFocus={auto} autoCapitalize={type === 'user' ? 'none' : undefined} maxLength={max} value={v} placeholder={ph} onChange={(e) => set(e.target.value)} />}</Fd>
);
export const Cash = ({ id, label, hint, err, v, set }) => <Fd id={id} label={label} hint={hint} err={err}><input className={'inp' + (err ? ' bad' : '')} id={id} inputMode="numeric" autoComplete="off" value={v ? money(v) : ''} onChange={(e) => set(digits(e.target.value))} /></Fd>;
export const Sel = ({ id, label, hint, err, v, set, options }) => <Fd id={id} label={label} hint={hint} err={err}><select className={'inp' + (err ? ' bad' : '')} id={id} value={v} onChange={(e) => set(e.target.value)}>{options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Fd>;
export const Opt = ({ on, onClick, title, text, disabled }) => <button type="button" className="opt" aria-pressed={!!on} disabled={disabled} onClick={onClick}><i /><span><b>{title}</b>{text ? <small>{text}</small> : null}</span></button>;
export const Kv = ({ rows }) => <ul className="kv">{rows.filter((r) => r && r[1] !== '' && r[1] != null).map((r) => <li key={r[0]}><span>{r[0]}</span><b>{r[1]}</b></li>)}</ul>;
export const Tag = ({ c, children }) => <span className={'tag ' + (c || '')}>{children}</span>;
export const Empty = ({ children }) => <div className="tw"><div className="empty">{children}</div></div>;

export function Dialog({ title, children, wide, lock }) {
  const { close } = useB();
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !lock) close(); }; document.addEventListener('keydown', k); lockScroll(true); return () => { document.removeEventListener('keydown', k); lockScroll(false); }; }, [lock, close]);
  return <div className="modal" onMouseDown={(e) => { if (e.target === e.currentTarget && !lock) close(); }}><div className={'mbox' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>{title ? <h2 className="noprint">{title}</h2> : null}{children}</div></div>;
}
// A question with fields: fields = [{ k, label, hint, area, cash, options, value }]; run(values) may throw an API error
export function Ask({ title, text, fields = [], ok, danger, run, done }) {
  const { t, lang, close, toast, reload } = useB();
  const [f, setF] = useState(() => Object.fromEntries(fields.map((x) => [x.k, x.value ?? (x.cash ? 0 : '')]))), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { const r = await run(f); await reload(); if (done) done(r); else { toast(t('Saved', 'ተመዝግቧል')); close(); } } catch (x) { setErr(errText(x, lang)); setBusy(false); } };
  return (
    <Dialog title={title}><form onSubmit={go} noValidate>
      {text ? <p style={{ margin: '6px 0' }}>{text}</p> : null}
      {fields.map((x, i) => { const p = { key: x.k, id: 'ask' + x.k, label: x.label, hint: x.hint, v: f[x.k], set: (v) => setF({ ...f, [x.k]: v }) }, { key, ...q } = p; return x.cash ? <Cash key={key} {...q} /> : x.options ? <Sel key={key} {...q} options={x.options} /> : <Txt key={key} {...q} area={x.area} auto={i === 0} mode={x.mode} max={x.max || 300} />; })}
      <div className="fe" role="alert">{err}</div>
      <div className="mbtns"><button type="button" className="btn ghost" onClick={close}>{t('Back', 'ተመለስ')}</button><button className={'btn' + (danger ? ' danger' : '')} disabled={busy}>{busy ? t('Please wait...', 'ይጠብቁ...') : ok}</button></div>
    </form></Dialog>
  );
}
export function Cred({ name, user, pw }) {
  const { t, close, toast } = useB(), text = name + '\n' + t('Username', 'የመለያ ስም') + ': ' + user + '\n' + t('Password', 'የይለፍ ቃል') + ': ' + pw + '\n' + location.origin + '/branch';
  return <Dialog title={t('Give these details to the person', 'እነዚህን ለሠራተኛው ይስጡ')} lock><p className="note">{t('The password is shown only now. It must be changed at the first sign-in.', 'የይለፍ ቃሉ የሚታየው አሁን ብቻ ነው። በመጀመሪያ ሲገቡ መቀየር አለበት።')}</p><pre className="cred">{text}</pre><div className="mbtns"><button className="btn ghost" onClick={() => navigator.clipboard && navigator.clipboard.writeText(text).then(() => toast(t('Copied', 'ተቀድቷል')))}>{t('Copy', 'ቅዳ')}</button><button className="btn" onClick={close}>{t('Done', 'ጨርሻለሁ')}</button></div></Dialog>;
}
export const hit = (q, ...a) => !q || a.join(' ').toLowerCase().includes(q.trim().toLowerCase());
