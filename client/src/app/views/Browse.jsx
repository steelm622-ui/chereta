import { useApp, useNow } from '../store.jsx';
import { Icon, Seg } from '../ui.jsx';
import { Card, FillCard } from './Cards.jsx';
import { BranchBox } from '../shared.jsx';
import Msgs from './Msgs.jsx';
import { grp } from '../lib.js';

export function Browse() {
  const { tr, lots, orgs, orgMap, view, patchView, isOpen } = useApp();
  useNow();
  const { mode, org, cat, sort, q } = view, qq = q.trim().toLowerCase();
  const a = lots.filter((l) => {
    if (!isOpen(l)) return false;
    if (mode !== 'all' && l.mode !== mode) return false;
    if (org !== 'all' && l.org !== org) return false;
    if (cat !== 'all' && grp(l) !== cat) return false;
    if (qq && !(l.title + ' ' + l.id + ' ' + (orgMap[l.org] ? orgMap[l.org].name : '') + ' ' + l.ref).toLowerCase().includes(qq)) return false;
    return true;
  }).sort((x, y) => (sort === 'low' ? x.price - y.price : sort === 'high' ? y.price - x.price : x.end - y.end));
  const clear = org !== 'all' || cat !== 'all' || mode !== 'all' || q;
  return (
    <>
      <Msgs />
      <label className="search"><Icon name="i-search" /><input id="q" type="search" autoComplete="off" placeholder={tr('search')} value={q} onChange={(e) => patchView({ q: e.target.value })} /></label>
      <div className="row">
        <Seg id="modes" options={[['all', tr('all')], ['live', tr('live')], ['sealed', tr('sealed_s')]]} value={mode} onChange={(m) => patchView({ mode: m })} />
        <select className="sort" id="sort" aria-label={tr('sort_by')} value={sort} onChange={(e) => patchView({ sort: e.target.value })}>
          <option value="end">{tr('s_end')}</option><option value="low">{tr('s_low')}</option><option value="high">{tr('s_high')}</option>
        </select>
      </div>
      <div className="chips" id="orgs">
        {cat !== 'all' ? <button type="button" className="chip" aria-pressed="true" onClick={() => patchView({ cat: 'all' })}>{tr('cat_' + cat)}<Icon name="i-close" /></button> : null}
        <button type="button" className="chip" aria-pressed={org === 'all'} onClick={() => patchView({ org: 'all' })}>{tr('o_all')}</button>
        {orgs.map((o) => <button key={o.id} type="button" className="chip" aria-pressed={org === o.id} onClick={() => patchView({ org: o.id })}>{o.name}</button>)}
      </div>
      {org !== 'all' && orgMap[org] ? <div className="bkcard"><BranchBox org={orgMap[org]} /></div> : null}
      <div className="count" id="count">{a.length} {tr('lots')}{clear ? <> · <button type="button" className="link" onClick={() => patchView({ org: 'all', cat: 'all', mode: 'all', q: '' })}>{tr('clear_filters')}</button></> : null}</div>
      <div className="list" id="list">
        {a.length ? <>{a.map((l, i) => <Card key={l.id} lot={l} i={i} />)}{a.length < 3 ? <FillCard wide={a.length === 1} /> : null}</> : <div className="empty"><p>{tr('none')}</p></div>}
      </div>
    </>
  );
}

// "Watchlist" and "My bids" tabs
export function ListTab({ kind }) {
  const { tr, lots, watch, bids, me } = useApp(), mine = new Set(((me && me.entries) || []).map((e) => e.lotId));
  useNow();
  const a = lots.filter((l) => (kind === 'watch' ? watch[l.id] : bids[l.id] || mine.has(l.id))).sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || a.end - b.end);
  return (
    <div className="list" id="list" style={{ marginTop: 6 }}>
      {a.length ? a.map((l, i) => <Card key={l.id} lot={l} i={i} showBid />) : <div className="empty"><h4>{tr(kind === 'watch' ? 'watch_t' : 'bids_t')}</h4><p>{tr(kind === 'watch' ? 'watch_d' : 'bids_d')}</p></div>}
    </div>
  );
}
