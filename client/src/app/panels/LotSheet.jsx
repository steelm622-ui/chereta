import { useEffect, useState } from 'react';
import { api } from '../../shared/api.js';
import { useApp, useNow } from '../store.jsx';
import { Icon, ModePill, OrgTag, Price, useShake } from '../ui.jsx';
import { BranchBox, licOk, useReqs } from '../shared.jsx';
import { noticeRows, rightToCancel, whoMayNot } from '../../shared/Notice.jsx';
import { CAT, H, dfmt, digits, dtfmt, fmt, grp, isTin, pad, parts } from '../lib.js';
import { conditionName, unitName } from '../../shared/goods.js';
import { noteText } from '../../shared/notes.js';
import { statusOf } from '../views/Cards.jsx';

const minBid = (l) => (l.tie && l.myBid ? l.myBid.amt : l.mode === 'live' ? (l.bidders === 0 ? Math.max(l.price, l.noReserve ? l.step : 0) : l.price + l.step) : Math.ceil(l.initial)); // equal offers: not less than the first offer

function Hero({ lot: l }) {
  const { tr } = useApp(); const [idx, setIdx] = useState(0), c = CAT[l.cat];
  const lotno = <span className="lotno">{tr('lotno')} {l.id}</span>;
  if (!l.photos.length) return <div className="tile hero" style={{ '--h': c.h }}><Icon name={c.icon} />{lotno}</div>;
  return (
    <div className="heroph">
      <div className="gal" onScroll={(e) => setIdx(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>{l.photos.map((p) => <img key={p} alt="" src={p} />)}</div>
      {lotno}
      {l.photos.length > 1 ? <div className="gal-d">{l.photos.map((p, i) => <i key={p} className={i === idx ? 'on' : ''} />)}</div> : null}
    </div>
  );
}

function Segs({ end }) {
  const { tr } = useApp(); const now = useNow(), left = end - now, p = parts(left);
  return (
    <div className={'segs' + (left < H ? ' hot' : '')} id="segs">
      {['d', 'h', 'm', 's'].map((k) => <div className="seg" key={k}><b key={k + p[k]} className="tick">{pad(p[k])}</b><span>{tr(k)}</span></div>)}
    </div>
  );
}

// "I have paid" and "I need more time": two short forms, one open at a time
function PayBox({ o }) {
  const { tr, settings, load, toast, errMsg } = useApp(); const [open, setOpen] = useState('pay'), [v, setV] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const send = async (ev) => {
    ev.preventDefault(); setBusy(true); setErr('');
    try { if (open === 'pay') await api.post('/api/orders/' + o.id + '/paynote', { ref: v }); else await api.post('/api/orders/' + o.id + '/extend', { reason: v }); toast(tr(open === 'pay' ? 'pay_sent_ok' : 'pay_ext_sent')); setV(''); await load(); } catch (e) { setErr(errMsg(e)); }
    setBusy(false);
  };
  const canAsk = !o.extended && !o.extStatus && settings.extendDays > 0;
  return (
    <form className="bidbox" onSubmit={send}>
      {o.extStatus ? <div className={'st ' + (o.extStatus === 'refused' ? 'bad' : 'good')}><span>{tr('ext_' + o.extStatus)}</span></div> : null}
      <label htmlFor="pbx">{tr(open === 'pay' ? 'pay_ref_l' : 'pay_why')}</label>
      {open === 'pay' ? <input className="inp" id="pbx" maxLength={60} autoComplete="off" value={v} onChange={(e) => { setV(e.target.value); setErr(''); }} /> : <textarea className="inp ta" id="pbx" maxLength={300} value={v} onChange={(e) => { setV(e.target.value); setErr(''); }} />}
      {err ? <div className="hint err" role="alert">{err}</div> : <div className="hint">{tr(open === 'pay' ? 'pay_ref_h' : 'pay_why_h', { n: settings.extendDays })}</div>}
      <button className="btn" disabled={busy}><Icon name="i-check" /><span>{tr(open === 'pay' ? 'pay_i_paid' : 'pay_ask')}</span></button>
      {canAsk || open !== 'pay' ? <button type="button" className="link" onClick={() => { setOpen(open === 'pay' ? 'ext' : 'pay'); setV(''); setErr(''); }}>{tr(open === 'pay' ? 'pay_need_time' : 'back')}</button> : null}
    </form>
  );
}

// The full notice: everything Art. 6(1) asks for, open to everyone
function FullNotice({ lot: l, org }) {
  const { tr, lang, settings } = useApp();
  return <details className="notice"><summary><Icon name="i-doc" />{tr('nt_full')}</summary><ul className="facts">{noticeRows(l, org, settings, lang).map(([a, b]) => <li key={a}><span>{a}</span><b>{b}</b></li>)}</ul><p className="note2">{rightToCancel(lang)}</p><p className="note2">{whoMayNot(lang)}</p></details>;
}

function Invoice({ o, l }) {
  const { tr, settings, orgMap, lang } = useApp();
  const org = orgMap[l.org], pct = o.amount ? Math.round(o.fee * 1000 / o.amount) / 10 : 0;
  const next = o.status === 'returning' ? tr('mg_returning', { l: l.title }) : o.status === 'awaiting_payment' && o.payRef ? tr('mg_pay_sent', { l: l.title }) : o.status === 'awaiting_approval' ? tr('mg_ord_wait', { l: l.title }) : o.status === 'awaiting_payment' ? tr('mg_ord_pay', { l: l.title, n: fmt(o.balance), d: dfmt(o.dueAt) }) : o.status === 'paid' ? tr('mg_ord_paid', { l: l.title, d: dfmt(o.pickupBy) }) : '';
  return (
    <>
      {next ? <div className="st good"><Icon name="i-shield" /><span>{next}</span></div> : null}
      <h3 className="h-title">{tr('pay_due')}</h3>
      <ul className="rows">
        <li><span>{tr('pay_bid')}</span><b>{fmt(o.amount)} ETB</b></li>
        {o.fee ? <li><span>{tr('pay_fee', { fee: pct })}</span><b>{fmt(o.fee)} ETB</b></li> : null}
        {o.deposit ? <li><span>{tr('pay_sec')}</span><b>- {fmt(o.deposit)} ETB</b></li> : null}
        <li><span>{tr('pay_bal')}</span><b>{fmt(o.balance)} ETB</b></li>
        {o.dueAt && o.status === 'awaiting_payment' ? <li><span>{tr('pay_by')}</span><b>{dfmt(o.dueAt)}</b></li> : null}
        {o.status === 'paid' && o.pickupBy ? <li><span>{tr('pay_pick')}</span><b>{dfmt(o.pickupBy)}</b></li> : null}
        {o.status === 'paid' && o.lapseAt ? <li><span>{tr('pay_lapse')}</span><b>{dfmt(o.lapseAt)}</b></li> : null}
        {o.rent ? <li><span>{tr('pay_rent')}</span><b>{fmt(o.rent)} ETB</b></li> : null}
        <li><span>{tr('o_orders')}</span><b>{tr('os_' + o.status)}</b></li>
      </ul>
      {o.note ? <p className="note2">{o.note}</p> : null}
      {o.status === 'awaiting_approval' ? <p className="note2">{tr('pay_await')}</p> : null}
      {o.status === 'awaiting_payment' && !o.payRef ? (
        <>
          {settings.payInstructions ? <p className="note2"><b>{tr('pay_how')}</b><br />{noteText(settings.payInstructions, lang)}</p> : null}
          {org ? <BranchBox org={org} /> : null}
          <PayBox o={o} />
        </>
      ) : null}
    </>
  );
}

// The checklist that replaces the old "register" box: what is done, what is next, one button for the next step.
function HowTo({ lot: l }) {
  const { tr, lang, me, role, settings, openAuth, openPanel, clock } = useApp(); const reqs = useReqs(), r = reqs(l);
  const e = ((me && me.entries) || []).find((x) => x.lotId === l.id);
  if (me && role !== 'bidder') return <div className="sealed-note"><Icon name="i-shield" /><span>{tr('b_noroles')}</span></div>;
  if (me && me.banUntil) return <div className="bidbox"><div className="st bad"><Icon name="i-close" /><span>{tr('en_banned', { d: dfmt(me.banUntil) })}</span></div></div>;
  const steps = [{ k: 'in', ok: !!me, t: tr('hb_signin') }];
  if (r.tin) steps.push({ k: 'tin', ok: !!me && isTin(me.tin), t: tr('hb_tin') });
  if (r.lic) steps.push({ k: 'lic', ok: !!me && licOk(me, clock), t: tr('hb_lic') });
  if (r.adult) steps.push({ k: 'ad', ok: !!me && !!me.adult, t: tr('hb_adult') });
  if (r.doc) {
    const st = e ? e.status : 'none';
    steps.push({ k: 'sec', ok: st === 'approved', wait: st === 'pending', t: tr('hb_sec'), d: st === 'pending' ? tr('en_pend') : st === 'rejected' ? tr('en_rej') + noteText(e.note, lang) : tr(r.sec ? 'hb_sec_d' : 'hb_doc_d', { a: fmt(settings.docFee), b: fmt(r.sec), p: l.secPct }) });
  } else steps.push({ k: 'sp', ok: e && e.status === 'approved', t: tr('hb_special'), d: tr('rq_none') });
  const next = steps.find((s) => !s.ok && !s.wait);
  const go = () => { if (!me) openAuth('in', tr('e_auth_required'), l.id); else openPanel('entry', { lotId: l.id }); };
  if (l.tie) return <div className="sealed-note"><Icon name="i-lock" /><span>{tr('tie_note')}</span></div>;
  return (
    <div className="howto">
      <h3 className="h-title">{tr('hb_t')}</h3>
      <ol className="hb">
        {steps.map((s, i) => (
          <li key={s.k} className={s.ok ? 'done' : s.wait ? 'wait' : s === next ? 'now' : ''}>
            <span className="hbn">{s.ok ? <Icon name="i-check" /> : i + 1}</span>
            <div><b>{s.t}</b>{s.d ? <small>{s.d}</small> : null}</div>
          </li>
        ))}
        <li className="">
          <span className="hbn">{steps.length + 1}</span>
          <div><b>{tr('hb_bid')}</b><small>{tr(l.mode === 'live' ? 'hb_live_d' : 'hb_sealed_d', { d: dtfmt(l.end) })}</small></div>
        </li>
      </ol>
      {next ? <button type="button" className="btn" onClick={go}><Icon name="i-shield" /><span>{!me ? tr('hb_go_signin') : tr(e && e.status === 'rejected' ? 'en_again' : 'hb_go_entry')}</span></button> : <div className="st"><span>{tr('en_pend')}</span></div>}
    </div>
  );
}

function BidBox({ lot: l }) {
  const { tr, errMsg, load, toast, showStamp, closeSheet, bids, isOpen } = useApp();
  const live = l.mode === 'live', b = bids[l.id], min = minBid(l);
  const [amt, setAmt] = useState(() => { const v = live ? min : (b ? b.amt : ''); return v ? fmt(v) : ''; });
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [shake, trig] = useShake();
  const set = (n) => { setAmt(n ? fmt(n) : ''); setErr(''); };
  const submit = async () => {
    const n = digits(amt);
    if (!isOpen(l)) { toast(tr('closed'), true); return; }
    if (n < min) { trig(); setErr(tr(live ? 'err_live' : 'err_seal') + ' ' + fmt(min) + ' ETB'); return; }
    setBusy(true);
    try {
      const r = await api.post('/api/lots/' + encodeURIComponent(l.id) + '/bid', { amount: n });
      setBusy(false);
      if (live) { toast(tr('toast_lead') + ' · ' + fmt(n) + ' ETB'); setAmt(fmt(r.price + l.step)); load(); } else { showStamp(r.ref, n); load(); setTimeout(closeSheet, 1900); }
    } catch (e) { setBusy(false); trig(); setErr(errMsg(e)); if (e.code === 'closed' || e.code === 'low_bid') load(); }
  };
  const chips = live ? [1, 2, 5].map((n) => [n, '+' + fmt(l.step * n), () => set(l.price + l.step * n)]) : [0, 5, 10, 25].map((p) => [p, p ? '+' + p + '%' : tr('initial'), () => set(Math.ceil(l.initial * (1 + p / 100)))]);
  const st = b ? statusOf(l, bids) : null;
  return (
    <div className="bidbox">
      {b ? <div className={'st ' + st.c} id="st"><Icon name={st.c === 'good' ? 'i-check' : 'i-close'} /><span>{(live ? (l.leader === 'you' ? tr('leading') : tr('outbid')) : tr('submitted') + ' · ' + tr('ref') + ' ' + b.ref) + ' · ' + fmt(b.amt) + ' ETB'}</span></div> : null}
      <label htmlFor="amt">{tr('your_bid')}</label>
      <div className={'amt' + (shake ? ' shake' : '')} id="amtbox"><input id="amt" inputMode="numeric" autoComplete="off" value={amt} onChange={(e) => { setAmt(digits(e.target.value) ? fmt(digits(e.target.value)) : ''); setErr(''); }} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} /><span>ETB</span></div>
      <div className={'hint' + (err ? ' err' : '')} id="hint">{err || <>{tr(live ? 'min_next' : 'min_seal')}: <b data-min>{fmt(min)}</b> ETB</>}</div>
      <div className="qs">{chips.map(([k, label, fn]) => <button key={k} type="button" className="chip" onClick={fn}>{label}</button>)}</div>
      {l.security ? <div className="dep"><span>{tr('deposit')}<br /><small>{tr('dep_note')}</small></span><b>{fmt(l.security)} ETB</b></div> : null}
      <button type="button" className={'btn' + (busy ? ' busy' : '')} id="go" disabled={busy} onClick={submit}><Icon name="i-shield" /><span>{live ? tr('place_live') : b ? tr('update_sealed') : tr('place_sealed')}</span></button>
    </div>
  );
}

export default function LotSheet({ id }) {
  const { tr, lang, clock, lotMap, orgMap, me, role, bids, closeSheet, isOpen, openPanel } = useApp();
  useNow();
  const l = lotMap[id];
  useEffect(() => { if (!l) closeSheet(); }, [l, closeSheet]);
  if (!l) return null;
  const org = orgMap[l.org] || {}, live = l.mode === 'live', open = isOpen(l), b = bids[l.id];
  const o = ((me && me.orders) || []).find((x) => x.lotId === l.id);
  const mine = ((me && me.complaints) || []).filter((c) => c.lotId === l.id);
  const bidReady = !!me && role === 'bidder' && !me.banUntil && ((me.entries || []).find((e) => e.lotId === l.id) || {}).status === 'approved';
  let tail;
  if (!open) {
    tail = (
      <>
        {l.status === 'sold' && l.youWon ? <><div className="st good"><Icon name="i-check" /><span>{tr('res_won_t')}</span></div>{o ? <Invoice o={o} l={l} /> : null}</>
          : l.status === 'sold' ? <div className={'st ' + (b ? 'bad' : 'good')}><Icon name={b ? 'i-close' : 'i-check'} /><span>{tr(b ? 'res_lost_t' : 'res_sold_t')}</span></div>
            : <><div className="st bad"><Icon name="i-close" /><span>{tr(l.status === 'unsold' ? 'res_unsold' : l.status === 'cancelled' ? 'os_cancelled' : 'res_closed')}</span></div>{l.note ? <p className="note2">{noteText(l.note, lang)}</p> : null}</>}
        {l.status === 'cancelled' && o ? <Invoice o={o} l={l} /> : null}
        {l.winner ? <><h3 className="h-title">{tr('win_t')}</h3><ul className="rows"><li><span>{l.winner}</span><b>{fmt(l.finalPrice)} ETB</b></li></ul></> : null}
        {l.results && l.results.length ? <><h3 className="h-title">{tr('all_offers')}</h3><ul className="hist">{l.results.map((r, i) => <li key={i} className={r.mine ? 'me' : ''}><span>{i + 1}. {r.mine ? tr('you') : r.name}</span><b>{fmt(r.amt)} ETB</b></li>)}</ul></> : null}
        {(b || (me && (me.entries || []).some((e) => e.lotId === l.id))) && role === 'bidder' ? (
          <>
            {mine.map((c) => <p key={c.id} className="note2"><b>{tr('cm_t')}</b><br />{c.body}{c.reply ? <><br /><b>{tr('cm_re')}</b> {c.reply}</> : null}</p>)}
            {l.status !== 'cancelled' && (!l.complainUntil || clock() <= l.complainUntil) ? <button type="button" className="btn-s" style={{ marginTop: 10 }} onClick={() => openPanel('cmp', { lotId: l.id })}>{tr('cm_btn')}{l.complainUntil ? ' · ' + tr('until', { d: dfmt(l.complainUntil) }) : ''}</button> : null}
          </>
        ) : null}
        <BranchBox org={org} />
      </>
    );
  } else if (bidReady && l.tie && !l.tieMine) tail = <div className="sealed-note"><Icon name="i-lock" /><span>{tr('tie_note')}</span></div>;
  else if (bidReady) tail = <>{l.tie ? <div className="st warn"><Icon name="i-lock" /><span>{tr('tie_mine')}</span></div> : null}<BidBox key={l.id} lot={l} /></>;
  else tail = <HowTo lot={l} />;
  const facts = (
    <ul className="facts">
      <li><span>{tr('office')}</span><b>{org.name}</b></li>
      <li><span>{tr('type')}</span><b>{tr('cat_' + grp(l))}</b></li>
      {l.src ? <li><span>{tr('l_src')}</span><b>{tr('src_' + l.src)}</b></li> : null}
      {l.ref ? <li><span>{tr('l_ref')}</span><b>{l.ref}</b></li> : null}
      {l.duty ? <li><span>{tr('l_duty')}</span><b>{tr('d_' + l.duty)}</b></li> : null}
      <li><span>{tr('inspect')}</span><b>{l.view || org.view || tr('inspect_v')}</b></li>
      <li><span>{tr(live ? 'ends_at' : 'opens_at')}</span><b>{dtfmt(l.end)}</b></li>
      {l.condition ? <li><span>{tr('cond')}</span><b>{conditionName(l.condition, lang)}{l.qty ? ' · ' + fmt(l.qty) + ' ' + unitName(l.unit, lang) : ''}</b></li> : null}
    </ul>
  );
  return (
    <>
      <div className="grab" id="grab"><i /></div>
      <button type="button" className="x" aria-label={tr('close')} onClick={closeSheet}><Icon name="i-close" /></button>
      <Hero lot={l} />
      <h2>{l.title}</h2>
      <div className="org"><OrgTag lot={l} /> · <ModePill mode={l.mode} /></div>
      {open ? <Segs end={l.end} /> : null}
      <div className="pricebox"><div className="price"><small>{l.status === 'sold' ? tr('res_sold') : live && l.bidders ? tr('current') : tr('initial')}</small>{l.noReserve && !l.bidders ? <b>{tr('no_reserve')}</b> : <><Price value={l.status === 'sold' ? l.finalPrice : l.price} /><i>ETB</i></>}{l.status === 'open' && !live ? <small>{tr('no_vat')}</small> : null}</div></div>
      {l.desc ? <p className="desc">{l.desc}</p> : null}
      {live && l.hist.length ? <><h3 className="h-title">{tr('history')}</h3><ul className="hist" id="hist">{l.hist.slice(0, 6).map((h, i) => <li key={i} className={h.mine ? 'me' : ''}><span>{h.mine ? tr('you') : lang === 'am' ? h.who.replace('Bidder', 'ተጫራች') : h.who}</span><b>{fmt(h.amt)} ETB</b></li>)}</ul></> : open && !live ? <div className="sealed-note"><Icon name="i-lock" /><span>{tr('sealed_note')}</span></div> : null}
      {tail}
      <h3 className="h-title">{tr('details')}</h3>
      {facts}
      <FullNotice lot={l} org={org} />
    </>
  );
}
