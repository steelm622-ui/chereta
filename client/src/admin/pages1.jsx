/** @jsxImportSource ./i18n */
import React, { useEffect, useState } from 'react';
import { shrinkImage } from '../shared/image.js';
import { api, useAdmin, useLoad, fmt, dt, d0, em, genpw, slug, Tag, St, Tbl, Toolbar, hit, Note, Modal, FormDialog, F, Cred, Photos, AskDialog, getLang } from './ui.jsx';
import { GROUPS } from '../shared/goods.js';
import { noteText } from '../shared/notes.js';

const shrinkPhoto = (f) => shrinkImage(f, 900, 'image/jpeg', 0.7);
const shrinkLogo = (f) => shrinkImage(f, 320, 'image/png', 0.85);

export function useConfirm() {
  const { open } = useAdmin();
  return (title, body, ok, run, danger = true) => open(<FormDialog title={title} ok={ok} danger={danger} onSubmit={run}>{typeof body === 'string' ? <p>{body}</p> : body}</FormDialog>);
}

/* ---------------- Dashboard ---------------- */
const Kpi = ({ l, v, s, onClick }) => <div className="kpi" style={onClick ? { cursor: 'pointer' } : undefined} onClick={onClick}><small>{l}</small><b>{v}</b>{s ? <span>{s}</span> : null}</div>;

export function Dashboard() {
  const { go } = useAdmin();
  const { data } = useLoad(async () => {
    const [o, en, ords, cm] = await Promise.all([api.get('/api/admin/overview'), api.get('/api/admin/entries?status=pending'), api.get('/api/admin/orders'), api.get('/api/admin/complaints')]);
    const law = await api.get('/api/admin/rules'); return { law, o, pending: en.entries.length, approve: ords.orders.filter((x) => x.status === 'awaiting_approval').length, unanswered: cm.complaints.filter((c) => !c.reply).length, refunds: (await api.get('/api/admin/entries?status=refund_due')).entries.length };
  });
  if (!data) return <p className="note">Loading...</p>;
  const { o } = data, max = Math.max(1, ...o.byBranch.map((b) => b.value));
  const todo = [
    [data.pending, 'bid registrations to check', 'entries'], [data.approve, 'winners to approve', 'orders'],
    [data.law.rules.filter((x) => !x.ok).length, 'settings that differ from the directive', 'rules'],
    [data.refunds, 'security deposits to return', 'entries'], [data.unanswered, 'complaints without a reply', 'complaints'],
  ].filter((x) => x[0] > 0);
  return (
    <>
      <div className="panel attn"><h3>Needs attention</h3>
        {todo.length ? <div className="todo">{todo.map(([n, t, tab]) => <button key={t} type="button" className="todo-i" onClick={() => go(tab)}><b>{n}</b><span>{t}</span><i>Open</i></button>)}</div> : <p className="note" style={{ margin: 0 }}>Nothing is waiting for you. All caught up.</p>}
      </div>
      <div className="cards">
        <Kpi l="Branches" v={o.activeBranches + ' / ' + o.branches} s="active / total" onClick={() => go('branches')} />
        <Kpi l="Registered bidders" v={fmt(o.bidders)} onClick={() => go('bidders')} />
        <Kpi l="Open lots" v={fmt(o.openLots)} s={o.liveLots + ' live'} onClick={() => go('lots')} />
        <Kpi l="Listed value (ETB)" v={fmt(o.listedValue)} s="starting prices" />
        <Kpi l="Lots sold" v={fmt(o.soldLots)} s={o.unsold + ' closed unsold'} />
        <Kpi l="Sales value (ETB)" v={fmt(o.soldValue)} s="winning bids" />
        <Kpi l="Buyer fees collected (ETB)" v={fmt(o.fees)} s="Commission income from paid sales" />
        <Kpi l="Awaiting payment" v={fmt(o.awaiting)} s={fmt(o.awaitingValue) + ' ETB; fees due ' + fmt(o.feesDue)} onClick={() => go('orders')} />
      </div>
      <div className="two">
        <div className="panel"><h3>Sales by branch</h3>
          {o.byBranch.length ? o.byBranch.map((b) => <div key={b.name} style={{ marginBottom: 12 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{b.name}{b.status !== 'active' ? <> <Tag c="bad">suspended</Tag></> : null}</span><b>{fmt(b.value)} ETB</b></div><div className="bar"><i style={{ width: Math.round(b.value * 100 / max) + '%' }} /></div><span className="note">{b.open} open, {b.sold} sold</span></div>) : <p className="note">No branches yet. Add the first one under Branches.</p>}
        </div>
        <div className="panel"><h3>Closing soon</h3>
          {o.closingSoon.length ? o.closingSoon.map((l) => <div key={l.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '7px 0', borderBottom: '1px solid var(--line)' }}><span>{l.title}<br /><span className="note">{l.org || ''} &middot; {l.id}</span></span><span className="note" style={{ whiteSpace: 'nowrap' }}>{dt(l.end_at)}</span></div>) : <p className="note">No open lots.</p>}
        </div>
      </div>
    </>
  );
}

/* ---------------- Branches ---------------- */
function AddBranch() {
  const { close, toast, reload } = useAdmin();
  const [f, setF] = useState({ kind: 'branch', name: '', username: '', password: genpw() }); const [touched, setTouched] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value, ...(k === 'name' && !touched ? { username: slug(e.target.value) } : {}) }));
  const { open } = useAdmin();
  return (
    <FormDialog title="Add a branch or organization" ok="Create account" onSubmit={async () => { const r = await api.post('/api/admin/branches', f); toast('Created'); reload(); open(<Cred title="Account created" name={r.name} user={r.username} pw={r.password} />); }}>
      <F id="bk" label="Type"><select className="inp" id="bk" value={f.kind} onChange={set('kind')}><option value="branch">Customs branch</option><option value="organization">Partner organization</option></select></F>
      <F id="bn" label="Name"><input className="inp" id="bn" autoFocus placeholder="e.g. Kality Customs Branch" value={f.name} onChange={set('name')} /></F>
      <F id="bu" label="Username" hint="Suggested from the name. You can change it."><input className="inp" id="bu" autoCapitalize="none" value={f.username} onChange={(e) => { setTouched(true); setF({ ...f, username: e.target.value }); }} /></F>
      <F id="bp" label="Temporary password" hint="They must change it at first sign-in."><input className="inp" id="bp" value={f.password} onChange={set('password')} /></F>
    </FormDialog>
  );
}
function EditBranch({ b }) {
  const { close, toast, reload } = useAdmin();
  const [f, setF] = useState({ name: b.name, kind: b.kind, bank: b.bank || '', account: b.account || '', holder: b.holder || '', cpo: b.cpo || '', address: b.address || '', phone: b.officePhone || '', view: b.view || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <FormDialog title={'Edit ' + b.name} ok="Save" onSubmit={async () => { await api.patch('/api/admin/branches/' + b.id, { ...f, name: f.name.trim() }); toast('Saved'); close(); reload(); }}>
      <F id="rn" label="Name"><input className="inp" id="rn" value={f.name} onChange={set('name')} /></F>
      <F id="rk" label="Type"><select className="inp" id="rk" value={f.kind} onChange={set('kind')}><option value="branch">Customs branch</option><option value="organization">Partner organization</option></select></F>
      <h4 style={{ margin: '14px 0 0' }}>Bank and office details</h4>
      <F id="rb" label="Bank"><input className="inp" id="rb" value={f.bank} onChange={set('bank')} /></F>
      <F id="ra" label="Account number"><input className="inp" id="ra" value={f.account} onChange={set('account')} /></F>
      <F id="rh" label="Account name"><input className="inp" id="rh" value={f.holder} onChange={set('holder')} /></F>
      <F id="rc" label="CPO payable to"><input className="inp" id="rc" value={f.cpo} onChange={set('cpo')} /></F>
      <F id="rd" label="Office address"><input className="inp" id="rd" value={f.address} onChange={set('address')} /></F>
      <F id="rt" label="Office phone"><input className="inp" id="rt" value={f.phone} onChange={set('phone')} /></F>
      <F id="rv" label="Viewing days and hours"><input className="inp" id="rv" value={f.view} onChange={set('view')} /></F>
    </FormDialog>
  );
}
function ResetPw({ who, url, user, after }) {
  const { open, toast } = useAdmin(); const [pw, setPw] = useState(genpw());
  return (
    <FormDialog title={'Reset password for ' + who} ok="Reset password" onSubmit={async () => { const r = await api.patch(url, { resetPassword: true, password: pw }); toast('Password reset'); open(<Cred title="Password reset" name={who} user={user} pw={r.password} />); }}>
      <F id="rp" label="New password" hint="They are signed out everywhere and must use this one."><input className="inp" id="rp" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} /></F>
    </FormDialog>
  );
}
function LogoDialog({ owner, name, has, onDone }) {
  const { close, toast, reload } = useAdmin(); const [err, setErr] = useState(''); const [v, setV] = useState(has); const [busy, setBusy] = useState(false);
  const pick = async (e) => { const f = e.target.files[0]; if (!f) return; setBusy(true); setErr(''); try { await api.put('/api/admin/logo/' + encodeURIComponent(owner), { data: await shrinkLogo(f) }); toast('Logo saved'); close(); reload(); onDone && onDone(); } catch (x) { setErr(x && x.code ? em(x) : 'That image could not be used.'); } setBusy(false); };
  const rm = async () => { try { await api.del('/api/admin/logo/' + encodeURIComponent(owner)); toast('Logo removed'); close(); reload(); onDone && onDone(); } catch (x) { setErr(em(x)); } };
  return (
    <Modal title={'Logo: ' + name} onClose={close}>
      <Note>Shown on the home page so bidders can recognise the organisation. Use a clear PNG or JPG, ideally on a transparent or white background. Only upload a logo you have permission to use.</Note>
      <div className="logoprev">{has ? <img alt="" src={'/api/logo/' + encodeURIComponent(owner) + '?v=' + has} /> : <span className="note">No logo yet</span>}</div>
      <input type="file" accept="image/*" onChange={pick} disabled={busy} />
      <div className="err" role="alert">{err}</div>
      <div className="mbtns">{has ? <button className="btn ghost danger-t" onClick={rm}>Remove logo</button> : null}<button className="btn ghost" onClick={close}>Close</button></div>
    </Modal>
  );
}
export { LogoDialog };

export function Branches() {
  const { open, toast, reload: rl, setTop, tick } = useAdmin(); const ask = useConfirm();
  const { data, reload } = useLoad(() => api.get('/api/admin/branches'), [tick]);
  const [q, setQ] = useState(''); const [st, setSt] = useState('all');
  useEffect(() => { setTop('Add branch or organization', () => open(<AddBranch />)); return () => setTop(null); }, []); // eslint-disable-line
  if (!data) return <p className="note">Loading...</p>;
  const rows = data.branches.filter((b) => (st === 'all' || b.status === st || b.kind === st) && hit(q, b.name, b.username));
  return (
    <>
      <Note>Customs branches and partner organizations (other bodies that sell through Chereta, such as utilities or courts) sign in at the branch workspace (/branch) with the username and password you create here.</Note>
      <Toolbar q={q} setQ={setQ} status={st} setStatus={setSt} count={rows.length} noun="accounts" placeholder="Search name or username" options={[['all', 'All'], ['active', 'Active'], ['suspended', 'Suspended'], ['branch', 'Customs branches'], ['organization', 'Partner organizations']]} />
      <Tbl cols={[['Logo'], ['Name'], ['Type'], ['Username'], ['Status'], ['Lots', 1], ['Open now', 1], ['Last sign-in'], ['']]} empty="Nothing yet. Tap Add branch or organization to create the first login.">
        {rows.map((b) => (
          <tr key={b.id}>
            <td>{b.logo ? <img className="lgt" alt="" src={'/api/logo/' + b.id + '?v=' + b.logo} /> : <span className="lgt none">{b.name.slice(0, 1).toUpperCase()}</span>}</td>
            <td><b>{b.name}</b></td><td><Tag c={b.kind === 'organization' ? 'gold' : ''}>{b.kind === 'organization' ? 'Partner organization' : 'Customs branch'}</Tag></td>
            <td>{b.username}</td><td><St s={b.status} /></td><td className="num">{b.lots}</td><td className="num">{b.open}</td><td>{dt(b.lastLogin)}</td>
            <td><div className="acts">
              <button onClick={() => open(<LogoDialog owner={String(b.id)} name={b.name} has={b.logo} />)}>Logo</button>
              <button onClick={() => open(<EditBranch b={b} />)}>Edit</button>
              <button onClick={() => open(<ResetPw who={b.name} user={b.username} url={'/api/admin/branches/' + b.id} />)}>Reset password</button>
              <button onClick={() => ask('Reset two-step sign-in for ' + b.name + '?', 'Use this when the phone was lost. They will sign in with the password only and set it up again.', 'Reset', async () => { await api.patch('/api/admin/branches/' + b.id, { resetTotp: true }); toast('Two-step sign-in reset'); open(null); })}>Reset 2FA</button>
              {b.status === 'active'
                ? <button className="d" onClick={() => ask('Suspend ' + b.name + '?', 'Its lots are hidden from the public site until you activate it again.', 'Suspend', async () => { await api.patch('/api/admin/branches/' + b.id, { status: 'suspended' }); toast('Branch suspended; its lots are hidden'); open(null); reload(); })}>Suspend</button>
                : <button onClick={async () => { try { await api.patch('/api/admin/branches/' + b.id, { status: 'active' }); toast('Branch activated'); reload(); } catch (e) { toast(em(e), true); } }}>Activate</button>}
              <button className="d" onClick={() => ask('Delete ' + b.name + '?', 'This removes the branch login permanently. A branch that has lots cannot be deleted; suspend it instead.', 'Delete', async () => { await api.del('/api/admin/branches/' + b.id); toast('Branch deleted'); open(null); reload(); })}>Delete</button>
            </div></td>
          </tr>
        ))}
      </Tbl>
    </>
  );
}

/* ---------------- Lots ---------------- */
const num = (s) => Number(String(s || '').replace(/[^\d]/g, '')) || 0;
const money = (s) => { const n = num(s); return n ? fmt(n) : ''; };
const BASES = [['import', 'Imported goods (CIF, duty and tax)'], ['lowdemand', 'Imported, low demand (CIF less 30%, live)'], ['market', 'Caught while leaving the country (market price)'], ['nodata', 'No price information (live, no starting price)']];

function PostLot({ branches }) {
  const { toast, close, reload } = useAdmin();
  const [f, setF] = useState({ org: branches[0] ? branches[0].id : '', title: '', grp: '', condition: '', qty: '1', unit: 'pcs', basis: 'import', cif: '', dutytax: '', market: '', mode: 'sealed', step: '', src: 'seized', ref: '', view: '', desc: '' }); const [ph, setPh] = useState([]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value }), cash = (k) => (e) => setF({ ...f, [k]: money(e.target.value) });
  const live = f.mode === 'live' || f.basis === 'lowdemand' || f.basis === 'nodata';
  const price = f.basis === 'import' ? (num(f.cif) && num(f.dutytax) ? Math.max(num(f.cif), num(f.dutytax)) : 0) : f.basis === 'lowdemand' ? Math.ceil(num(f.cif) * 0.7) : f.basis === 'market' ? num(f.market) : 0;
  return (
    <FormDialog title="Post a sale for a branch" ok="Publish notice" onSubmit={async () => {
      if (f.title.trim().length < 3) throw { message: 'Enter the name of the goods.' };
      const r = await api.post('/api/lots', { orgId: Number(f.org), title: f.title.trim(), grp: f.grp, condition: f.condition, qty: f.qty, unit: f.unit, basis: f.basis, cif: num(f.cif), dutytax: num(f.dutytax), market: num(f.market), mode: live ? 'live' : 'sealed', step: live ? num(f.step) : 0, src: f.src, ref: f.ref.trim(), view: f.view.trim() || undefined, desc: f.desc.trim(), photos: ph });
      toast('Published: ' + r.id); close(); reload();
    }}>
      <Note>Branches normally do this themselves in the branch workspace. The goods are added to the branch warehouse register, and the sale opens at 10:00 on the first day the notice period allows.</Note>
      <F id="lb" label="Branch"><select className="inp" id="lb" value={f.org} onChange={set('org')}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></F>
      <F id="lt" label="Name of the goods"><input className="inp" id="lt" maxLength={120} autoFocus placeholder="e.g. Toyota Hilux 2016" value={f.title} onChange={set('title')} /></F>
      <div className="two"><div><F id="lc" label="Kind"><select className="inp" id="lc" value={f.grp} onChange={set('grp')}><option value="">Choose</option>{GROUPS.map((g) => <option key={g[0]} value={g[0]}>{g[getLang() === 'am' ? 2 : 1]}</option>)}</select></F></div><div><F id="lcd" label="Condition"><select className="inp" id="lcd" value={f.condition} onChange={set('condition')}><option value="">Choose</option><option value="new">New</option><option value="used">Used</option><option value="damaged">Damaged</option><option value="other">Other</option></select></F></div></div>
      <div className="two"><div><F id="lq" label="Quantity"><input className="inp" id="lq" inputMode="decimal" value={f.qty} onChange={set('qty')} /></F></div><div><F id="lu" label="Unit"><input className="inp" id="lu" value={f.unit} onChange={set('unit')} /></F></div></div>
      <div className="two"><div><F id="ls" label="Source"><select className="inp" id="ls" value={f.src} onChange={set('src')}><option value="seized">Confiscated</option><option value="abandoned">Abandoned</option></select></F></div><div><F id="lr" label={f.src === 'seized' ? 'Final decision no.' : 'Declaration no.'}><input className="inp" id="lr" maxLength={60} value={f.ref} onChange={set('ref')} /></F></div></div>
      <F id="lba" label="How the price is set"><select className="inp" id="lba" value={f.basis} onChange={set('basis')}>{BASES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></F>
      <div className="two">{f.basis === 'import' || f.basis === 'lowdemand' ? <div><F id="lcif" label="CIF (ETB)"><input className="inp" id="lcif" inputMode="numeric" value={f.cif} onChange={cash('cif')} /></F></div> : null}{f.basis === 'import' ? <div><F id="ldt" label="Duty and tax total (ETB)"><input className="inp" id="ldt" inputMode="numeric" value={f.dutytax} onChange={cash('dutytax')} /></F></div> : null}{f.basis === 'market' ? <div><F id="lmp" label="Market price (ETB)"><input className="inp" id="lmp" inputMode="numeric" value={f.market} onChange={cash('market')} /></F></div> : null}</div>
      <p className="note"><b>Starting price: {f.basis === 'nodata' ? 'none' : fmt(price) + ' ETB'}</b></p>
      <div className="two"><div><F id="lm" label="Type of sale"><select className="inp" id="lm" value={live ? 'live' : 'sealed'} disabled={f.basis === 'lowdemand' || f.basis === 'nodata'} onChange={set('mode')}><option value="sealed">Sealed tender</option><option value="live">Live auction</option></select></F></div>{live ? <div><F id="lsp" label="Smallest raise (ETB)"><input className="inp" id="lsp" inputMode="numeric" value={f.step} onChange={cash('step')} /></F></div> : null}</div>
      <F id="lv" label="When and where people can see the goods" hint="Leave empty to use the branch's usual times."><input className="inp" id="lv" maxLength={200} value={f.view} onChange={set('view')} /></F>
      <F id="le" label="Description"><textarea className="inp" id="le" maxLength={1000} value={f.desc} onChange={set('desc')} /></F>
      <label>Photos (up to 3)</label><Photos photos={ph} setPhotos={setPh} shrink={shrinkPhoto} />
    </FormDialog>
  );
}
function Bids({ id }) {
  const { close } = useAdmin(); const { data } = useLoad(() => api.get('/api/admin/lots/' + encodeURIComponent(id) + '/bids'), [id]);
  return (
    <Modal title={'Bids on ' + id} onClose={close}>
      {!data ? <p className="note">Loading...</p> : data.sealed ? <p>{data.count} sealed {data.count === 1 ? 'offer' : 'offers'} in the box. Amounts and names stay hidden from everyone, administrators included, until the opening time.</p> : data.bids.length ? <div className="tw" style={{ marginTop: 10 }}><table><thead><tr><th>Bidder</th><th>Phone</th><th className="num">Amount</th><th>Receipt</th><th>Time</th></tr></thead><tbody>{data.bids.map((x, i) => <tr key={i}><td>{x.name}</td><td>{x.phone || ''}</td><td className="num">{fmt(x.amount)}</td><td>{x.ref || ''}</td><td>{dt(x.created_at)}</td></tr>)}</tbody></table></div> : <p className="note">No bids.</p>}
      <div className="mbtns"><button className="btn" onClick={close}>Close</button></div>
    </Modal>
  );
}
function Extend({ l }) {
  const { toast, close, reload } = useAdmin(); const [h, setH] = useState('24');
  return <FormDialog title={'Extend ' + l.id} ok="Extend" onSubmit={async () => { await api.post('/api/admin/lots/' + encodeURIComponent(l.id) + '/extend', { hours: Number(h) }); toast('Extended'); close(); reload(); }}>
    <F id="eh" label="Extra hours" hint={'Now closes ' + dt(l.end)}><input className="inp" id="eh" inputMode="numeric" autoFocus value={h} onChange={(e) => setH(e.target.value)} /></F></FormDialog>;
}
function Cancel({ l }) {
  const { toast, close, reload } = useAdmin(); const [r, setR] = useState('');
  return <FormDialog title={'Cancel ' + l.id + '?'} ok="Cancel lot" danger onSubmit={async () => { await api.post('/api/admin/lots/' + encodeURIComponent(l.id) + '/cancel', { reason: r.trim() }); toast('Lot cancelled'); close(); reload(); }}>
    <F id="cr" label="Reason (shown to bidders)"><input className="inp" id="cr" autoFocus placeholder="e.g. A better way to sell was found" value={r} onChange={(e) => setR(e.target.value)} /></F>
    <p className="note">Bids on this lot are void and approved security deposits are marked for refund. This cannot be undone.</p></FormDialog>;
}

export function Lots() {
  const { open, toast, setTop, tick } = useAdmin();
  const { data } = useLoad(async () => { const [a, b] = await Promise.all([api.get('/api/admin/lots'), api.get('/api/admin/branches')]); return { lots: a.lots, branches: b.branches }; }, [tick]);
  const [q, setQ] = useState(''); const [st, setSt] = useState('all');
  const act = data ? data.branches.filter((b) => b.status === 'active') : [];
  useEffect(() => { setTop('Post for a branch', () => { if (!act.length) { if (data) toast('Create an active branch first (Branches page).', true); return; } open(<PostLot branches={act} />); }); return () => setTop(null); }, [data]); // eslint-disable-line
  if (!data) return <p className="note">Loading...</p>;
  const rows = data.lots.filter((l) => (st === 'all' || l.status === st) && hit(q, l.title, l.id, l.org));
  return (
    <>
      <Toolbar q={q} setQ={setQ} status={st} setStatus={setSt} count={rows.length} noun="lots" placeholder="Search title, lot number or branch" options={[['all', 'All statuses'], ['open', 'Open'], ['sold', 'Sold'], ['unsold', 'Unsold'], ['cancelled', 'Cancelled']]} />
      <Tbl cols={[['Lot'], ['Branch'], ['Type'], ['Status'], ['Price', 1], ['Bidders', 1], ['Closes'], ['Winner'], ['']]} empty="No lots match.">
        {rows.map((l) => (
          <tr key={l.id}><td><b>{l.title}</b><br /><span className="note">{l.id}</span></td><td>{l.org}</td><td>{l.mode === 'live' ? 'Live' : 'Sealed'}</td><td><St s={l.status} />{l.note ? <><br /><span className="note">{noteText(l.note, getLang())}</span></> : null}</td>
            <td className="num">{fmt(l.status === 'sold' ? l.finalPrice : l.price)}</td><td className="num">{l.bidders}</td><td>{dt(l.end)}</td><td>{l.winner || '-'}</td>
            <td><div className="acts"><button onClick={() => open(<Bids id={l.id} />)}>Bids</button>{l.status === 'open' ? <><button onClick={() => open(<Extend l={l} />)}>Extend</button><button className="d" onClick={() => open(<Cancel l={l} />)}>Cancel</button></> : null}</div></td></tr>
        ))}
      </Tbl>
    </>
  );
}

/* ---------------- Orders ---------------- */
export function Orders() {
  const { toast, setTop, tick } = useAdmin(); const ask = useConfirm(); const { open } = useAdmin();
  const { data, reload } = useLoad(() => api.get('/api/admin/orders'), [tick]);
  const [q, setQ] = useState(''); const [st, setSt] = useState('all');
  useEffect(() => { setTop('Export CSV', () => { window.location.href = '/api/admin/orders.csv'; }); return () => setTop(null); }, []); // eslint-disable-line
  if (!data) return <p className="note">Loading...</p>;
  const go = async (o, v) => { try { if (v === 'approve') await api.post('/api/orders/' + o.id + '/approve', { decision: v }); else await api.post('/api/orders/' + o.id + '/status', { status: v }); toast('Updated'); reload(); } catch (e) { toast(em(e), true); } };
  const askFor = (o, v) => open({
    reject: <AskDialog title="Do not approve this result?" text="The security is returned and the goods go back on sale." ok="Do not approve" danger fields={[['reason', 'Reason']]} run={(f) => api.post('/api/orders/' + o.id + '/approve', { decision: 'reject', reason: f.reason || '' })} />,
    paid: <AskDialog title="Payment received" text={o.buyer + ' · ' + fmt(o.balance) + ' ETB'} ok="Record" fields={[['ref', 'Bank receipt number']]} run={(f) => api.post('/api/orders/' + o.id + '/status', { status: 'paid', ref: f.ref || '' })} />,
    collected: <AskDialog title="Goods handed over" ok="Record" fields={[['receiver', 'Name of the person receiving'], ['plate', 'Vehicle plate']]} run={(f) => api.post('/api/orders/' + o.id + '/status', { status: 'collected', receiver: f.receiver || '', plate: f.plate || '' })} />,
    extend: <AskDialog title="Give more time?" text={o.extReason ? 'Buyer\u2019s reason: ' + o.extReason : 'Possible once, for a good reason.'} ok="Give more time" fields={o.extReason ? [] : [['reason', 'Reason']]} run={(f) => api.post('/api/orders/' + o.id + '/extend', { decision: 'grant', reason: f.reason || '' })} />,
  }[v]);
  const rows = data.orders.filter((o) => (st === 'all' || o.status === st) && hit(q, o.title, o.lotId, o.branch, o.buyer, o.buyerPhone));
  const opts = [['all', 'All statuses'], ...['awaiting_approval', 'awaiting_payment', 'paid', 'collected', 'defaulted', 'unclaimed', 'returning'].map((s) => [s, { returning: 'Money to return', awaiting_approval: 'Needs approval', awaiting_payment: 'Awaiting payment', paid: 'Paid', collected: 'Collected', defaulted: 'Did not pay', unclaimed: 'Not collected' }[s]])];
  return (
    <>
      <Toolbar q={q} setQ={setQ} status={st} setStatus={setSt} count={rows.length} noun="sales" placeholder="Search lot, branch or buyer" options={opts} />
      <Tbl cols={[['Lot'], ['Branch'], ['Buyer'], ['Winning bid', 1], ['Security paid', 1], ['Balance', 1], ['Deadline'], ['Status'], ['']]} empty="No sales yet. Orders appear here when lots close with a winner.">
        {rows.map((o) => (
          <tr key={o.id}><td><b>{o.title}</b><br /><span className="note">{o.lotId}</span></td><td>{o.branch}</td><td>{o.buyer}<br /><span className="note">+251 {o.buyerPhone}</span></td>
            <td className="num">{fmt(o.amount)}</td><td className="num">{fmt(o.deposit)}</td><td className="num">{fmt(o.balance)}</td>
            <td>{o.status === 'paid' ? d0(o.pickupBy) : o.status === 'awaiting_payment' ? d0(o.dueAt) : '-'}{o.rent ? <><br /><span className="note">Rent {fmt(o.rent)}</span></> : null}</td>
            <td><St s={o.status} />{o.note ? <><br /><span className="note">{noteText(o.note, getLang())}</span></> : null}</td>
            <td><div className="acts">
              {o.status === 'awaiting_approval' ? <><button onClick={() => go(o, 'approve')}>Approve</button><button className="d" onClick={() => askFor(o, 'reject')}>Do not approve</button></> : null}
              {o.status === 'awaiting_payment' ? <><button onClick={() => (o.payRef ? go(o, 'paid') : askFor(o, 'paid'))}>{o.payRef ? 'Payment ' + o.payRef + ' is correct' : 'Record payment'}</button>{o.payRef ? <button className="d" onClick={() => ask('Payment not found?', 'If the payment day has passed, the buyer loses the security immediately.', 'Not found', async () => { await api.post('/api/orders/' + o.id + '/status', { status: 'notfound' }); open(null); reload(); })}>Not found</button> : null}{!o.extended ? <button onClick={() => askFor(o, 'extend')}>{o.extStatus === 'asked' ? 'More time (asked)' : 'More time'}</button> : null}</> : null}
              {o.status === 'paid' ? <><button onClick={() => askFor(o, 'collected')}>Handed over</button>{o.lapseAt && o.lapseAt < Date.now() ? <button className="d" onClick={() => ask('Record as not collected?', 'The 15 working days have passed. All the money paid goes to the state and the goods go back on sale.', 'Not collected', async () => { await api.post('/api/orders/' + o.id + '/status', { status: 'unclaimed' }); open(null); reload(); })}>Not collected</button> : null}</> : null}
              {o.status === 'returning' ? <button onClick={() => go(o, 'returned')}>Money returned</button> : null}
            </div></td></tr>
        ))}
      </Tbl>
    </>
  );
}
