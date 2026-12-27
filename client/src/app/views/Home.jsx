import { useEffect, useState } from 'react';
import { useApp, useNow } from '../store.jsx';
import { Icon, Seg } from '../ui.jsx';
import { Card, FillCard } from './Cards.jsx';
import Msgs from './Msgs.jsx';
import { CAT, CATS, H, DAY, dfmt, fmt, grp, logoURL } from '../lib.js';

function Banner({ open }) {
  const { tr, goTab, openLot, lang } = useApp();
  useNow();
  const liveN = open.filter((l) => l.mode === 'live').length, soon = open.filter((l) => l.end - Date.now() < 6 * H).length;
  const live = open.filter((l) => l.mode === 'live').sort((a, b) => a.end - b.end), [at, setAt] = useState(0), top = live.length ? live[at % live.length] : null;
  useEffect(() => { if (live.length < 2) return undefined; const t = setInterval(() => setAt((x) => x + 1), 4500); return () => clearInterval(t); }, [live.length]); // the live lots take turns
  return (
    <section className="banner">
      <div className="gv" aria-hidden="true"><i className="gr" /><i className="gr g2" /><span className="gh"><Icon name="i-hammer" /></span><u className="gb" /></div>
      <div>
        <small>{tr('t_browse')}</small>
        <h1 className="bn">{tr(liveN || !open.length ? 'live_n' : 'open_n', { n: liveN || open.length })}</h1>
        <p>{tr('soon_n', { n: soon })}</p>
        <button type="button" className="btn-s" onClick={() => goTab('browse', { mode: liveN ? 'live' : 'all', org: 'all', cat: 'all', q: '' })}>{tr(liveN ? 'see_live' : 'see_all_l')}</button>
        {top ? <button type="button" className="nowb" onClick={() => openLot(top.id)}><span className="nwt"><small><i className="dot" />{tr('nb_t')}</small><b key={top.id}>{top.title}</b></span><em key={top.id + top.price}>{fmt(top.price)} ETB</em></button> : null}
      </div>
      <i className="edge" aria-hidden="true" />
    </section>
  );
}

function OrgCards({ kind, open, children }) {
  const { orgs, tr, goTab } = useApp();
  return (
    <div className="orgs">
      {orgs.filter((o) => o.kind === kind).map((g, i) => (
        <button key={g.id} type="button" className="oc" style={{ '--i': i, '--h': g.h }} onClick={() => goTab('browse', { org: g.id, cat: 'all', mode: 'all', q: '' })}>
          <div className="t2">{g.logo ? <img className="lgimg" alt="" src={logoURL(g.id, g.logo)} /> : <span className="mono">{g.m}</span>}<span className="cnt">{open.filter((l) => l.org === g.id).length}</span></div>
          <div className="nm">{g.name}</div>
          <div className="hn">{tr('see_lots')}<Icon name="i-arrow" /></div>
        </button>
      ))}
      {children}
    </div>
  );
}

function Posts() {
  const { posts, tr, orgMap, clock } = useApp();
  const [kind, setKind] = useState('news'), [openKey, setOpenKey] = useState({});
  const list = posts.filter((p) => p.kind === (kind === 'news' ? 'news' : 'tender'));
  return (
    <>
      <div className="sec"><h2>{tr('nt_t')}</h2></div>
      <Seg id="ntseg" options={[['news', tr('n_news')], ['tenders', tr('n_tend')]]} value={kind} onChange={setKind} className="two" />
      <div className="nlist" id="nlist">
        {!list.length ? <div className="empty" style={{ gridColumn: '1/-1' }}><Icon name={kind === 'news' ? 'i-news' : 'i-doc'} /><p>{tr('nt_none')}</p></div> : list.map((x, i) => {
          const key = kind + x.id, open = !!openKey[key], tender = kind !== 'news';
          const og = tender && x.org_id && orgMap[String(x.org_id)] ? orgMap[String(x.org_id)].name + ' · ' : '';
          const dl = x.closes_at ? Math.ceil((x.closes_at - clock()) / DAY) : 0;
          return (
            <article key={key} className={'ni' + (open ? ' open' : '')} style={{ '--i': i }}>
              <div className="hd"><span className="tl"><Icon name={tender ? 'i-doc' : 'i-news'} /></span>
                <div style={{ minWidth: 0 }}><h4>{x.title}</h4><time>{tender ? og + (x.ref ? tr('tref') + ' ' + x.ref : '') : dfmt(x.created_at)}</time></div></div>
              <p>{x.body}</p>
              {tender && x.closes_at ? <div className="tags"><span className="pill sealed">{tr('tclose')} {dfmt(x.closes_at)}</span><span className={'pill ' + (dl <= 5 ? 'bad' : 'good')}>{dl > 0 ? tr('days_left', { n: dl }) : tr('t_closed')}</span></div> : null}
              <button type="button" className="more" onClick={() => setOpenKey((o) => ({ ...o, [key]: !o[key] }))}>{open ? tr('less') : tr('more')}</button>
            </article>
          );
        })}
      </div>
    </>
  );
}

export default function Home() {
  const { tr, lots, orgs, goTab, isOpen } = useApp();
  useNow();
  const open = lots.filter(isOpen), nB = orgs.filter((o) => o.kind === 'branch').length, nP = orgs.length - nB;
  return (
    <>
      <Msgs />
      <Banner open={open} />
      {nB ? <><div className="sec"><h2>{tr('orgs_t')}</h2><span>{nB}</span></div><OrgCards kind="branch" open={open}>{orgs.length < 4 ? <FillCard wide /> : null}</OrgCards></> : null}
      {nP ? <><div className="sec"><h2>{tr('orgs_p')}</h2><span>{nP}</span></div><OrgCards kind="organization" open={open} /></> : null}
      <div className="sec"><h2>{tr('cats_t')}</h2></div>
      <div className="cats">
        {CATS.map((g, i) => (
          <button key={g} type="button" className="cc" style={{ '--i': i }} onClick={() => goTab('browse', { cat: g, org: 'all', mode: 'all', q: '' })}>
            <span className="tile" style={{ '--h': CAT[g].h }}><Icon name={CAT[g].icon} /></span>{tr('cat_' + g)}<small>{open.filter((l) => grp(l) === g).length}</small>
          </button>
        ))}
      </div>
      {open.length ? <><div className="sec"><h2>{tr('soon_t')}</h2><button type="button" className="seeall" onClick={() => goTab('browse', { mode: 'all', org: 'all', cat: 'all', q: '', sort: 'end' })}>{tr('see_all')} ({open.length})</button></div><div className="list">{open.slice().sort((a, b) => a.end - b.end).slice(0, 3).map((l, i) => <Card key={l.id} lot={l} i={i} />)}</div></> : null}
      <Posts />
    </>
  );
}
