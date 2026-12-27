import { useApp, useNow } from '../store.jsx';
import { Icon, ModePill, OrgTag, Price, TimeLeft } from '../ui.jsx';
import { CAT, fmt } from '../lib.js';
import { conditionName } from '../../shared/goods.js';

export function statusOf(l, bids) {
  const b = bids[l.id]; if (!b) return null;
  if (l.status === 'sold') return l.youWon ? { c: 'good', k: 'res_won' } : { c: 'bad', k: 'res_lost' };
  if (l.status === 'cancelled') return { c: 'bad', k: 'os_cancelled' };
  if (l.status !== 'open') return { c: 'bad', k: 'res_closed' };
  if (l.mode === 'live') return l.leader === 'you' ? { c: 'good', k: 'status_lead' } : { c: 'bad', k: 'status_out' };
  return { c: 'good', k: 'status_sub' };
}

export function Card({ lot: l, i, showBid }) {
  const { tr, lang, openLot, watch, toggleWatch, bids } = useApp();
  useNow();
  const c = CAT[l.cat], st = statusOf(l, bids), w = !!watch[l.id];
  return (
    <article className="card" style={{ '--i': i }} tabIndex={0} onClick={() => openLot(l.id)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openLot(l.id); }}>
      <div className={'tile' + (l.photos.length ? ' ph' : '')} style={{ '--h': c.h }}>{l.photos.length ? <img alt="" loading="lazy" src={l.photos[0]} /> : <Icon name={c.icon} />}</div>
      <div className="info">
        <div className="org"><OrgTag lot={l} /></div>
        <h3>{l.title}</h3>
        <div className="meta"><ModePill mode={l.mode} />{l.src ? <span className="src">{tr('src_' + l.src)}</span> : null}{l.special ? <span className="src">{tr('sp_t')}</span> : null}{l.condition ? <span>{conditionName(l.condition, lang)}</span> : null}<span>{l.bidders} {lang === 'en' && l.bidders === 1 ? 'bidder' : tr('bidders')}</span><span>{l.id}</span></div>
      </div>
      <button className={'heart'} type="button" aria-pressed={w} aria-label={tr('w_on')} onClick={(e) => { e.stopPropagation(); toggleWatch(l.id); }}><Icon name="i-heart" /></button>
      <div className="foot">
        <div className="price"><small>{l.status === 'sold' ? tr('res_sold') : l.mode === 'live' && l.bidders ? tr('current') : tr('initial')}</small>{l.noReserve && !l.bidders ? <b className="nores">{tr('no_reserve')}</b> : <><Price value={l.status === 'sold' ? l.finalPrice : l.price} /><i>ETB</i></>}</div>
        <TimeLeft end={l.end} status={l.status} />
      </div>
      {showBid && st ? <div className="mybid"><span>{tr('my_bid')} <b>{fmt(bids[l.id].amt)} ETB</b></span><span className={'pill ' + st.c}>{tr(st.k)}</span></div> : null}
    </article>
  );
}

export function FillCard({ wide }) {
  const { tr, settings } = useApp();
  const steps = [tr('fc_1'), tr('fc_2', { p: settings.depositPercent }), tr('fc_3'), tr('fc_4')];
  return <div className={'fillc' + (wide ? ' wide' : '')}><div className="fb"><h3>{tr('fc_t')}</h3><ol>{steps.map((x, i) => <li key={i}>{x}</li>)}</ol></div></div>;
}
