/** @jsxImportSource ./i18n */
import React, { useEffect, useState } from 'react';
import { api, useAdmin, useLoad, fmt, dt, d0, em, genpw, slug, Tag, St, Tbl, Toolbar, hit, Note, FormDialog, F, Cred, AskDialog } from './ui.jsx';
import { LogoDialog, useConfirm } from './pages1.jsx';

/* ---------------- Bid registrations ---------------- */
export function Entries() {
  const { toast, tick, open } = useAdmin();
  const { data, reload } = useLoad(() => Promise.all(['pending', 'refund_due', 'forfeited'].map((s) => api.get('/api/admin/entries?status=' + s))), [tick]);
  const [q, setQ] = useState('');
  if (!data) return <p className="note">Loading...</p>;
  const act = (p) => p.then(() => { toast('Updated'); open(null); reload(); }, (e) => { toast(em(e), true); });
  const cols = [['Lot'], ['Bidder'], ['Document receipt'], ['CPO / cheque'], ['Security', 1], ['']];
  const sec = (title, list, kind, empty) => {
    const rows = list.entries.filter((e) => hit(q, e.title, e.lotId, e.branch, e.bidder, e.phone, e.docRef, e.cpoNo));
    return (
      <>
        <h3 style={{ marginTop: kind === 'decide' ? 0 : 22 }}>{title} <span className="note">({rows.length})</span></h3>
        <Tbl cols={cols} empty={empty}>{rows.map((e) => (
          <tr key={e.id}><td><b>{e.title}</b><br /><span className="note">{e.lotId} &middot; {e.branch}</span></td>
            <td>{e.bidder}<br /><span className="note">+251 {e.phone || ''} &middot; TIN {e.tin || '-'}</span></td><td>{e.docRef || '-'}</td><td>{e.cpoNo || '-'}<br /><span className="note">{e.cpoBank || ''}</span></td><td className="num">{fmt(e.amount)}</td>
            <td>{kind === 'decide' ? <div className="acts"><button onClick={() => act(api.post('/api/entries/' + e.id + '/decide', { decision: 'approve' }))}>Approve</button><button className="d" onClick={() => open(<AskDialog danger title="Reject this registration?" text="The bidder sees your reason and can register again." ok="Reject" fields={[['note', 'Reason']]} run={(f) => { if ((f.note || '').trim().length < 3) throw { code: 'need_reason' }; return api.post('/api/entries/' + e.id + '/decide', { decision: 'reject', note: f.note }); }} />)}>Reject</button></div>
              : kind === 'refund' ? <div className="acts"><button onClick={() => open(<AskDialog title="Security returned" text={e.bidder + ' · ' + fmt(e.amount) + ' ETB'} ok="Record" fields={[['ref', 'Receipt or letter number']]} run={(f) => { if ((f.ref || '').trim().length < 2) throw { code: 'need_ref' }; return api.post('/api/entries/' + e.id + '/refund', f); }} />)}>Mark returned</button></div> : null}</td></tr>))}</Tbl>
      </>
    );
  };
  return (
    <>
      <Note>Branches normally check these for their own lots. You can act on any of them.</Note>
      <Toolbar q={q} setQ={setQ} count={data[0].entries.length + data[1].entries.length + data[2].entries.length} noun="in total" placeholder="Search lot, bidder, phone or receipt" />
      {sec('Waiting for check', data[0], 'decide', 'Nothing waiting.')}
      {sec('Security to return', data[1], 'refund', 'Nothing to return.')}
      {sec('Forfeited security', data[2], '', 'None.')}
    </>
  );
}

/* ---------------- Bidders ---------------- */
function Reset({ u }) {
  const { open, toast } = useAdmin(); const [pw, setPw] = useState(genpw());
  return <FormDialog title={'Reset password for ' + u.name} ok="Reset password" onSubmit={async () => { const r = await api.patch('/api/admin/users/' + u.id, { resetPassword: true, password: pw }); toast('Password reset'); open(<Cred at={u.role === 'admin' ? '/admin' : '/'} title="Password reset" name={u.name} user={u.username} pw={r.password} />); }}>
    <F id="rp" label="New password" hint="Give it to the person. They are signed out everywhere."><input className="inp" id="rp" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} /></F></FormDialog>;
}
function useUserActions(reload) {
  const { toast, open } = useAdmin(); const ask = useConfirm();
  const patch = (u, body, msg) => api.patch('/api/admin/users/' + u.id, body).then(() => { toast(msg); open(null); reload(); }, (e) => toast(em(e), true));
  return {
    reset: (u) => open(<Reset u={u} />), reset2fa: (u) => ask('Reset two-step sign-in for ' + u.name + '?', 'Use this when the phone was lost. They will sign in with the password only and set it up again.', 'Reset', () => api.patch('/api/admin/users/' + u.id, { resetTotp: true }).then(() => { toast('Two-step sign-in reset'); open(null); })), unban: (u) => patch(u, { unban: true }, 'Ban lifted'), activate: (u) => patch(u, { status: 'active' }, 'Updated'),
    suspend: (u) => ask('Suspend ' + u.name + '?', 'They are signed out and cannot sign in until you activate the account again.', 'Suspend', () => api.patch('/api/admin/users/' + u.id, { status: 'suspended' }).then(() => { toast('Updated'); open(null); reload(); })),
  };
}
export function Bidders() {
  const { tick } = useAdmin(); const { data, reload } = useLoad(() => api.get('/api/admin/users?role=bidder'), [tick]); const A = useUserActions(reload);
  const [q, setQ] = useState(''); const [st, setSt] = useState('all');
  if (!data) return <p className="note">Loading...</p>;
  const rows = data.users.filter((u) => (st === 'all' || (st === 'banned' ? !!u.banUntil : u.status === st)) && hit(q, u.name, u.phone, u.username, u.tin, u.license));
  return (
    <>
      <Note>A bidder who fails to pay for two winning bids at one branch in one budget year is banned from all branches for one year. You can lift a ban here.</Note>
      <Toolbar q={q} setQ={setQ} status={st} setStatus={setSt} count={rows.length} noun="bidders" placeholder="Search name, phone or TIN" options={[['all', 'All'], ['active', 'Active'], ['suspended', 'Suspended'], ['banned', 'Banned']]} />
      <Tbl cols={[['Name'], ['Phone'], ['TIN / licence'], ['Status'], ['Lots bid on', 1], ['Registered'], ['Last sign-in'], ['']]} empty="No bidders match.">
        {rows.map((u) => (
          <tr key={u.id}><td><b>{u.name}</b></td><td>+251 {u.phone || u.username}</td><td>{u.tin || '-'}<br /><span className="note">{u.license || ''}</span></td>
            <td><St s={u.status} />{u.banUntil ? <><br /><Tag c="bad">Banned until {d0(u.banUntil)}</Tag></> : null}</td><td className="num">{u.bids || 0}</td><td>{d0(u.createdAt)}</td><td>{dt(u.lastLogin)}</td>
            <td><div className="acts">{u.banUntil ? <button onClick={() => A.unban(u)}>Lift ban</button> : null}<button onClick={() => A.reset(u)}>Reset password</button>{u.status === 'active' ? <button className="d" onClick={() => A.suspend(u)}>Suspend</button> : <button onClick={() => A.activate(u)}>Activate</button>}</div></td></tr>))}
      </Tbl>
    </>
  );
}

/* ---------------- Complaints ---------------- */
export function Complaints() {
  const { tick, open } = useAdmin(); const { data } = useLoad(() => api.get('/api/admin/complaints'), [tick]);
  const [q, setQ] = useState(''); const [st, setSt] = useState('all');
  if (!data) return <p className="note">Loading...</p>;
  const rows = data.complaints.filter((c) => (st === 'all' || (st === 'open' ? !c.reply : !!c.reply)) && hit(q, c.title, c.lotId, c.by, c.body));
  return (
    <>
      <Toolbar q={q} setQ={setQ} status={st} setStatus={setSt} count={rows.length} noun="complaints" placeholder="Search lot, bidder or text" options={[['all', 'All'], ['open', 'No reply yet'], ['done', 'Replied']]} />
      <Tbl cols={[['Lot'], ['Bidder'], ['Complaint'], ['Reply'], ['Sent']]} empty="No complaints.">
        {rows.map((c, i) => <tr key={i}><td><b>{c.title}</b><br /><span className="note">{c.lotId}</span></td><td>{c.by}</td><td>{c.body}</td><td>{c.reply || <div className="acts"><button onClick={() => open(<AskDialog title="Reply to the complaint" text={c.body} ok="Send reply" fields={[['reply', 'Your reply']]} run={(f) => api.post('/api/complaints/' + c.id + '/reply', { reply: f.reply || '' })} />)}>Reply</button></div>}</td><td>{dt(c.at)}</td></tr>)}
      </Tbl>
    </>
  );
}

/* ---------------- News and tenders ---------------- */
function AddPost({ branches }) {
  const { toast, close, reload } = useAdmin(); const [f, setF] = useState({ kind: 'news', title: '', body: '', org: '', ref: '', closes: '' }); const set = (k) => (e) => setF({ ...f, [k]: e.target.value }); const tender = f.kind === 'tender';
  return (
    <FormDialog title="New post" ok="Publish" onSubmit={async () => { await api.post('/api/admin/posts', { kind: f.kind, title: f.title.trim(), body: f.body.trim(), orgId: tender && f.org ? Number(f.org) : null, ref: tender ? f.ref.trim() : '', closesAt: tender && f.closes ? Date.parse(f.closes + 'T23:59:00+03:00') : null }); toast('Published'); close(); reload(); }}>
      <F id="pk" label="Type"><select className="inp" id="pk" value={f.kind} onChange={set('kind')}><option value="news">News</option><option value="tender">Tender</option></select></F>
      <F id="pt" label="Title"><input className="inp" id="pt" autoFocus value={f.title} onChange={set('title')} /></F>
      <F id="pb" label="Text"><textarea className="inp" id="pb" value={f.body} onChange={set('body')} /></F>
      {tender ? <>
        <F id="po" label="Branch"><select className="inp" id="po" value={f.org} onChange={set('org')}><option value="">All / Commission</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></F>
        <F id="pr" label="Reference"><input className="inp" id="pr" value={f.ref} onChange={set('ref')} /></F>
        <F id="pc" label="Closing date"><input className="inp" type="date" id="pc" value={f.closes} onChange={set('closes')} /></F></> : null}
    </FormDialog>
  );
}
export function Posts() {
  const { open, toast, setTop, tick } = useAdmin(); const ask = useConfirm();
  const { data, reload } = useLoad(async () => { const [s, b] = await Promise.all([api.get('/api/state'), api.get('/api/admin/branches')]); return { posts: s.posts, branches: b.branches }; }, [tick]);
  const [q, setQ] = useState(''); const [st, setSt] = useState('all');
  useEffect(() => { setTop('New post', () => open(<AddPost branches={data ? data.branches : []} />)); return () => setTop(null); }, [data]); // eslint-disable-line
  if (!data) return <p className="note">Loading...</p>;
  const rows = data.posts.filter((p) => (st === 'all' || p.kind === st) && hit(q, p.title, p.ref));
  return (
    <>
      <Toolbar q={q} setQ={setQ} status={st} setStatus={setSt} count={rows.length} noun="posts" placeholder="Search title or reference" options={[['all', 'All'], ['news', 'News'], ['tender', 'Tenders']]} />
      <Tbl cols={[['Type'], ['Title'], ['Branch / ref'], ['Closes'], ['Posted'], ['']]} empty="No news or tenders yet.">
        {rows.map((p) => <tr key={p.id}><td><Tag c={p.kind === 'tender' ? 'gold' : ''}>{p.kind === 'tender' ? 'Tender' : 'News'}</Tag></td><td><b>{p.title}</b></td><td>{(p.org_id && (data.branches.find((b) => b.id === p.org_id) || {}).name) || ''} {p.ref || ''}</td><td>{d0(p.closes_at)}</td><td>{d0(p.created_at)}</td>
          <td><div className="acts"><button className="d" onClick={() => ask('Delete this post?', 'It disappears from the public site.', 'Delete', async () => { await api.del('/api/admin/posts/' + p.id); toast('Deleted'); open(null); reload(); })}>Delete</button></div></td></tr>)}
      </Tbl>
    </>
  );
}

/* ---------------- Administrators ---------------- */
function AddStaff() {
  const { open, toast, reload } = useAdmin(); const [f, setF] = useState({ name: '', username: '', password: genpw() }); const [t, setT] = useState(false);
  return (
    <FormDialog title="Add an administrator" ok="Create administrator" onSubmit={async () => { const r = await api.post('/api/admin/users', f); reload(); toast('Created'); open(<Cred at="/admin" title="Administrator created" name={r.name} user={r.username} pw={r.password} />); }}>
      <F id="an" label="Full name"><input className="inp" id="an" autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, ...(t ? {} : { username: slug(e.target.value.split(' ')[0]) }) })} /></F>
      <F id="au" label="Username" hint="Suggested from the name. You can change it."><input className="inp" id="au" autoCapitalize="none" value={f.username} onChange={(e) => { setT(true); setF({ ...f, username: e.target.value }); }} /></F>
      <F id="ap" label="Temporary password" hint="They must change it at first sign-in."><input className="inp" id="ap" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></F>
    </FormDialog>
  );
}
export function Staff() {
  const { me, open, setTop, tick } = useAdmin(); const { data, reload } = useLoad(() => api.get('/api/admin/users?role=admin'), [tick]); const A = useUserActions(reload);
  useEffect(() => { setTop('Add administrator', () => open(<AddStaff />)); return () => setTop(null); }, []); // eslint-disable-line
  if (!data) return <p className="note">Loading...</p>;
  return (
    <>
      <Note>Administrators can control everything in the system. Add only trusted Commission staff.</Note>
      <Tbl cols={[['Name'], ['Username'], ['Status'], ['Last sign-in'], ['']]}>
        {data.users.map((u) => <tr key={u.id}><td><b>{u.name}</b></td><td>{u.username}</td><td><St s={u.status} /></td><td>{dt(u.lastLogin)}</td>
          <td><div className="acts">{u.id === me.id ? <span className="note">You</span> : <><button onClick={() => A.reset(u)}>Reset password</button><button onClick={() => A.reset2fa(u)}>Reset 2FA</button>{u.status === 'active' ? <button className="d" onClick={() => A.suspend(u)}>Suspend</button> : <button onClick={() => A.activate(u)}>Activate</button>}</>}</div></td></tr>)}
      </Tbl>
    </>
  );
}

/* ---------------- Settings ---------------- */
const DEFAULTS = { depositPercent: '30', docFee: '400', buyerFeePercent: '0', paymentDays: '3', extendDays: '7', pickupDays: '15', complaintDays: '3', specialMax: '300000', noLicenceMax: '100000', noticeFirst: '7', noticeRepeat: '5', enforceNotice: '1', require2fa: '0', minBidders: '2', specialPayDays: '1', tieHours: '24', rentPerDay: '0', antiSnipeMinutes: '2', holidays: '', payInstructions: 'Pay the full balance to the branch bank account shown on the lot, then enter the receipt number on the lot page. Bring the receipt and your ID to the branch to collect the goods.', brandName: 'Chereta', supportPhone: '', supportEmail: '', supportAddress: '' };
const NUMERIC = new Set(['depositPercent', 'docFee', 'buyerFeePercent', 'specialMax', 'noLicenceMax', 'rentPerDay', 'paymentDays', 'extendDays', 'pickupDays', 'complaintDays', 'noticeFirst', 'noticeRepeat', 'enforceNotice', 'require2fa', 'minBidders', 'specialPayDays', 'tieHours', 'antiSnipeMinutes']);
const GROUPS = [
  ['Money rules', 'Fees and deposits set by the Directive.', [
    ['depositPercent', 'Bid security', '%', 'Share of the starting price secured by CPO or certified cheque. A change applies to new notices only; sales already announced keep theirs.'],
    ['docFee', 'Tender document fee', 'ETB', 'Non-refundable, paid once per lot.'],
    ['buyerFeePercent', 'Buyer fee', '%', 'Of the winning bid. The draft directive does not provide for such a fee, so keep 0.'],
    ['specialMax', 'Special sale limit', 'ETB', 'Up to this price no bid security is needed.'],
    ['noLicenceMax', 'No licence or TIN needed up to', 'ETB', 'For special sales only.'],
    ['rentPerDay', 'Storage rent per day', 'ETB', 'Charged for each day after the collection day. The amount is not in the directive; use the warehouse tariff.'],
    ['payInstructions', 'Payment instructions for winners', '', 'Shown to the winner after they are approved.', 'ta']]],
  ['Time rules', 'Deadlines in working days unless stated.', [
    ['paymentDays', 'Time to pay and collect', 'days', 'After the manager approves the winner.'], ['specialPayDays', 'Time to pay in a special sale', 'days', 'The directive says immediately.'],
    ['extendDays', 'One extension', 'days', 'Given once by the branch manager for a good reason.'],
    ['pickupDays', 'Paid goods are forfeited after', 'days', 'Counted from the collection day.'],
    ['complaintDays', 'Time to complain', 'days', 'After the winner notice.'],
    ['noticeFirst', 'Notice for a first sale', 'days', ''],
    ['noticeRepeat', 'Notice for a repeat sale', 'days', ''],
    ['enforceNotice', 'Enforce the notice minimum', '', 'Turn off for demos: lots can then run for any number of days.', 'bool'],
    ['minBidders', 'Minimum bidders', 'bidders', 'Live auctions and special sales with fewer bidders close unsold.'],
    ['tieHours', 'Re-bid time for equal sealed bids', 'hours', ''],
    ['antiSnipeMinutes', 'Anti-sniping extension (live lots)', 'min', 'A late bid extends the end time by this much.'],
    ['holidays', 'Extra public holidays', '', 'One per line: 2027-03-10 Eid al-Fitr. Fixed holidays, Fasika and Siklet are already known; add the Islamic holidays every year when the dates are confirmed.', 'ta']]],
  ['Security', 'Sign-in protection.', [['require2fa', 'Require two-step sign-in for staff', '', 'Administrators and branch staff must use an authenticator app. Anyone without it is asked to set it up at the next sign-in.', 'bool']]],
  ['Site identity and contact', 'Shown on the public site.', [
    ['brandName', 'Site name', '', ''], ['supportPhone', 'Support phone', '', ''], ['supportEmail', 'Support email', '', ''], ['supportAddress', 'Head office address', '', '']]],
];
export function Settings() {
  const { toast, tick } = useAdmin(); const [r, setR] = useState(null); const [f, setF] = useState({}); const [base, setBase] = useState({}); const [busy, setBusy] = useState(false); const [bump, setBump] = useState(0); const { open } = useAdmin();
  const load = () => api.get('/api/admin/settings').then((x) => { const s = {}; Object.keys(DEFAULTS).forEach((k) => { s[k] = String(x.settings[k] == null ? DEFAULTS[k] : x.settings[k]); }); setR(x); setF(s); setBase(s); }, (e) => toast(em(e), true));
  useEffect(() => { load(); }, [tick, bump]); // eslint-disable-line
  const dirty = Object.keys(f).filter((k) => f[k] !== base[k]);
  useEffect(() => { const h = (e) => { if (dirty.length) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h); }, [dirty.length]);
  if (!r) return <p className="note">Loading...</p>;
  const bad = Object.keys(f).filter((k) => NUMERIC.has(k) && (f[k] === '' || isNaN(Number(f[k])) || Number(f[k]) < 0));
  const save = async () => { setBusy(true); const body = {}; Object.keys(f).forEach((k) => { body[k] = NUMERIC.has(k) ? Number(f[k]) : f[k]; }); try { await api.put('/api/admin/settings', body); toast('Settings saved'); setBase(f); } catch (e) { toast(em(e), true); } setBusy(false); };
  const field = ([k, label, unit, hint, kind]) => (
    <div key={k} className="sf">
      <label htmlFor={'s_' + k}>{label}{f[k] !== DEFAULTS[k] ? <button type="button" className="lnk-i rst" title={'Default: ' + (kind === 'bool' ? (DEFAULTS[k] === '1' ? 'on' : 'off') : DEFAULTS[k] || 'empty')} onClick={() => setF({ ...f, [k]: DEFAULTS[k] })}>Reset to default</button> : null}</label>
      {kind === 'ta' ? <textarea className="inp" id={'s_' + k} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        : kind === 'bool' ? <label className="chk"><input type="checkbox" id={'s_' + k} checked={f[k] === '1'} onChange={(e) => setF({ ...f, [k]: e.target.checked ? '1' : '0' })} /> <span>{f[k] === '1' ? 'On' : 'Off (demo mode)'}</span></label>
        : <div className="unit"><input className={'inp' + (bad.includes(k) ? ' bad' : '')} id={'s_' + k} inputMode={NUMERIC.has(k) ? 'decimal' : undefined} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />{unit ? <span>{unit}</span> : null}</div>}
      {hint ? <span className="note">{hint}</span> : null}
    </div>
  );
  return (
    <>
      <div className="two">
        {GROUPS.slice(0, 3).map(([t, d, fs]) => <div className="panel" key={t}><h3>{t}</h3><p className="note" style={{ marginTop: -6 }}>{d}</p>{fs.map(field)}</div>)}
      </div>
      <div className="panel"><h3>{GROUPS[3][0]}</h3><p className="note" style={{ marginTop: -6 }}>{GROUPS[3][1]}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 6 }}>{r.logo ? <img className="lgt big" alt="" src={'/api/logo/site?v=' + r.logo} /> : <span className="lgt big none">C</span>}<button className="btn ghost sm" type="button" onClick={() => open(<LogoDialog owner="site" name="Commission (site header)" has={r.logo} onDone={() => setBump(bump + 1)} />)}>Commission logo</button></div>
        <div className="two">{GROUPS[3][2].map(field)}</div></div>
      <div className={'savebar' + (dirty.length ? ' show' : '')} role="region" aria-label="Unsaved changes">
        <span>{dirty.length ? dirty.length + ' unsaved change' + (dirty.length > 1 ? 's' : '') : 'All changes saved'}{bad.length ? ' · fix the highlighted numbers' : ''}</span>
        <span className="spacer" />
        <button className="btn ghost" type="button" disabled={!dirty.length || busy} onClick={() => setF(base)}>Discard</button>
        <button className="btn" type="button" disabled={!dirty.length || busy || bad.length > 0} onClick={save}>{busy ? 'Saving...' : 'Save settings'}</button>
      </div>
    </>
  );
}

/* ---------------- Activity log ---------------- */
export function Audit() {
  const { tick } = useAdmin(); const { data } = useLoad(() => api.get('/api/admin/audit'), [tick]); const [q, setQ] = useState('');
  if (!data) return <p className="note">Loading...</p>;
  const rows = data.entries.filter((e) => hit(q, e.actor, e.action, e.target, e.detail));
  return (
    <>
      <Toolbar q={q} setQ={setQ} count={rows.length} noun="entries" placeholder="Search who, action or target" />
      <Tbl cols={[['When'], ['Who'], ['Action'], ['Target'], ['Detail']]} empty="No activity yet.">
        {rows.map((e, i) => <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{dt(e.ts)}</td><td>{e.actor}</td><td>{e.action}</td><td>{e.target}</td><td>{e.detail}</td></tr>)}
      </Tbl>
    </>
  );
}
