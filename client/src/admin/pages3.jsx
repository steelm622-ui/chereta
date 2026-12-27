/** @jsxImportSource ./i18n */
import React, { useState } from 'react';
import { api, useAdmin, useLoad, fmt, d0, em, Tag, St, Tbl, Toolbar, hit, Note, getLang } from './ui.jsx';
import { groupName, srcName, unitName, wayName } from '../shared/goods.js';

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
