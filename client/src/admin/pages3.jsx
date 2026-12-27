/** @jsxImportSource ./i18n */
import React, { useState } from 'react';
import { api, useAdmin, useLoad, fmt, d0, em, Tag, St, Tbl, Toolbar, hit, Note, getLang } from './ui.jsx';
import { groupName, srcName, unitName, wayName } from '../shared/goods.js';

/* ---------------- Directive check ---------------- */
const show = (k, v) => (k === 'enforceNotice' ? (String(v) === '1' ? 'On' : 'Off') : fmt(v));
export function Rules() {
  const { tick, toast, reload, go } = useAdmin(); const { data: d } = useLoad(() => api.get('/api/admin/rules'), [tick]);
  if (!d) return <p className="note">Loading...</p>;
  const bad = d.rules.filter((r) => !r.ok), year = String(d.year + 1);
  const apply = async () => { try { const r = await api.post('/api/admin/rules/apply'); toast(r.changed + ' setting(s) changed'); reload(); } catch (e) { toast(em(e), true); } };
  const other = [
    [!d.noBank.length, 'Every branch has a bank account and a CPO name', d.noBank.join(', '), 'branches'], [!d.noView.length, 'Every branch has viewing times (Art. 6(1)(e))', d.noView.join(', '), 'branches'],
    [!d.noDecision, 'Confiscated goods have a final decision number', d.noDecision + ' item(s) without one. They cannot be sold until it is entered.', 'warehouse'], [!d.heldLong, 'No free goods in stock for more than 6 months', d.heldLong + ' item(s)', 'warehouse'],
    [String(d.holidays || '').includes(year), 'Islamic holidays entered for ' + year, 'Add the dates in Settings. Notice and payment days are counted without them until then.', 'settings'],
  ];
  return (
    <>
      <Note>Compares the live settings with the draft Customs Goods Disposal Directive (2019 E.C.). The draft has no number and no signature yet, so confirm with the Legal Department before you rely on it.</Note>
      <div className={'panel attn' + (bad.length ? '' : ' okp')}><h3>{bad.length ? bad.length + ' setting' + (bad.length > 1 ? 's differ' : ' differs') + ' from the directive' : 'All settings match the directive'}</h3>
        {bad.length ? <button className="btn" onClick={apply}>Use the directive values</button> : <p className="note" style={{ margin: 0 }}>Nothing to change.</p>}{d.openOld ? <p className="note">{d.openOld} open sale(s) keep the bid security they were announced with (Art. 17).</p> : null}</div>
      <Tbl cols={[['Rule'], ['Article'], ['Directive', 1], ['Now', 1], ['']]}>{d.rules.map((r) => <tr key={r.key}><td>{r.label}</td><td>{r.art}</td><td className="num">{show(r.key, r.want)}</td><td className="num"><b>{show(r.key, r.have)}</b></td><td><Tag c={r.ok ? 'ok' : 'bad'}>{r.ok ? 'Matches' : 'Different'}</Tag></td></tr>)}</Tbl>
      <h3 style={{ marginTop: 24 }}>Things to complete</h3>
      <Tbl cols={[['Check'], ['Detail'], ['']]}>{other.map(([ok, t, why, tab]) => <tr key={t}><td>{t}</td><td>{ok ? '' : why}</td><td><div className="acts">{ok ? <Tag c="ok">Done</Tag> : <button onClick={() => go(tab)}>Open</button>}</div></td></tr>)}</Tbl>
    </>
  );
}

/* ---------------- Warehouses of all branches ---------------- */
export function Warehouse() {
  const { tick } = useAdmin(); const { data: d } = useLoad(() => api.get('/api/admin/goods'), [tick]); const [q, setQ] = useState(''), [st, setSt] = useState('in');
  if (!d) return <p className="note">Loading...</p>;
  const now = Date.now(), old = (g) => g.status !== 'out' && now - g.createdAt > 183 * 86400000;
  const rows = d.goods.filter((g) => (st === 'all' || (st === 'in' ? g.status !== 'out' : st === 'hold' ? !!g.hold && g.status !== 'out' : st === 'old' ? old(g) : g.status === st)) && hit(q, g.no, g.title, g.branch, g.ref, g.ownerName, JSON.stringify(g.spec))), open = d.disposals.filter((x) => x.status === 'open');
  return (
    <>
      <div className="cards"><div className="kpi"><small>Items in stock</small><b>{fmt(d.goods.filter((g) => g.status !== 'out').length)}</b></div><div className="kpi"><small>Under legal hold</small><b>{d.goods.filter((g) => g.hold && g.status !== 'out').length}</b></div><div className="kpi"><small>Over 6 months in stock</small><b>{d.goods.filter(old).length}</b></div><div className="kpi"><small>Transfers and destruction open</small><b>{open.length}</b></div></div>
      <Toolbar q={q} setQ={setQ} status={st} setStatus={setSt} count={rows.length} noun="items" placeholder="Search name, code, chassis, owner" options={[['in', 'In stock'], ['stored', 'Free to dispose of'], ['listed', 'On sale'], ['hold', 'Legal hold'], ['old', 'Over 6 months'], ['out', 'Left'], ['all', 'All']]} />
      <p style={{ marginTop: 0 }}><a className="lnk-i" href="/api/goods.csv">Download all as Excel/CSV</a></p>
      <Tbl cols={[['Goods'], ['Branch'], ['Kind'], ['Quantity', 1], ['Source'], ['Place'], ['Received'], ['Status']]} empty="No goods match.">{rows.slice(0, 500).map((g) => <tr key={g.id}><td><b>{g.title}</b><br /><span className="note">{g.no}{g.ref ? ' · ' + g.ref : ''}</span></td><td>{g.branch}</td><td>{groupName(g.grp, getLang())}</td><td className="num">{fmt(g.qty)} {unitName(g.unit, getLang())}</td><td>{srcName(g.src, getLang())}</td><td>{[g.warehouse, g.shelf].filter(Boolean).join(' / ') || '-'}</td><td>{d0(g.createdAt)}</td><td>{g.hold ? <><Tag c="bad">Legal hold</Tag><br /><span className="note">{g.hold}</span></> : <St s={g.status} />}{g.closedAs ? <><br /><span className="note">{wayName(g.closedAs, getLang())}</span></> : null}</td></tr>)}</Tbl>
    </>
  );
}
