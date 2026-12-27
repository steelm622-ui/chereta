import { useApp } from '../store.jsx';
import { Icon } from '../ui.jsx';
import { dfmt, fmt } from '../lib.js';
import { noteText } from '../../shared/notes.js';

// Short status messages on top of Home / Browse: what is waiting for this person
export function useMessages() {
  const { me, role, tr, lang, lotMap, isOpen } = useApp();
  if (!me) return [];
  const out = [], lt = (id) => (lotMap[id] ? lotMap[id].title : id);
  if (role === 'bidder') {
    if (me.banUntil) out.push({ t: 'bad', x: tr('en_banned', { d: dfmt(me.banUntil) }) });
    (me.orders || []).forEach((o) => {
      const x = lt(o.lotId) || o.title, k = o.status;
      if (k === 'awaiting_approval') out.push({ t: 'warn', lot: o.lotId, x: tr('mg_ord_wait', { l: x }) });
      else if (k === 'awaiting_payment' && o.payRef) out.push({ t: 'good', lot: o.lotId, x: tr('mg_pay_sent', { l: x }) });
      else if (k === 'awaiting_payment') out.push({ t: 'warn', lot: o.lotId, x: tr('mg_ord_pay', { l: x, n: fmt(o.balance), d: dfmt(o.dueAt) }) });
      else if (k === 'paid') out.push({ t: 'good', lot: o.lotId, x: tr('mg_ord_paid', { l: x, d: dfmt(o.pickupBy) }) });
      else if (k === 'returning') out.push({ t: 'warn', lot: o.lotId, x: tr('mg_returning', { l: x }) });
      else if (k === 'defaulted' || k === 'cancelled' || k === 'unclaimed') out.push({ t: 'bad', lot: o.lotId, x: tr('os_' + k) + ': ' + x });
    });
    (me.entries || []).forEach((e) => {
      const l = lotMap[e.lotId], x = lt(e.lotId);
      if (l && isOpen(l) && l.tieMine) out.push({ t: 'warn', lot: e.lotId, x: tr('mg_tie', { l: x }) });
      else if (e.status === 'approved' && l && isOpen(l) && !l.myBid && !l.tie) out.push({ t: 'good', lot: e.lotId, x: tr('mg_en_ok', { l: x }) });
      else if (e.status === 'pending') out.push({ t: 'warn', lot: e.lotId, x: tr('mg_en_wait', { l: x }) });
      else if (e.status === 'rejected') out.push({ t: 'bad', lot: e.lotId, x: tr('mg_en_no', { l: x }) + ' ' + noteText(e.note, lang) });
      else if (e.status === 'refund_due') out.push({ t: 'warn', lot: e.lotId, x: tr('mg_ref_due', { l: x, n: fmt(e.amount) }) });
      else if (e.status === 'refunded') out.push({ t: 'good', lot: e.lotId, x: tr('mg_ref_ok', { l: x }) });
      else if (e.status === 'forfeited') out.push({ t: 'bad', lot: e.lotId, x: tr('mg_forf', { l: x }) });
    });
    (me.complaints || []).forEach((c) => { if (c.reply) out.push({ t: 'good', lot: c.lotId, x: tr('mg_cmp', { l: lt(c.lotId) }) + ' ' + c.reply }); });
  } else if (role === 'branch') {
    const n = (a, f) => (a || []).filter(f).length;
    const pe = n(me.entries, (e) => e.status === 'pending'), rf = n(me.entries, (e) => e.status === 'refund_due'), wa = n(me.orders, (o) => o.status === 'awaiting_approval'), cp = n(me.complaints, (c) => !c.reply);
    if (pe) out.push({ t: 'warn', nav: 1, x: tr('mg_b_ent', { n: pe }) });
    if (wa) out.push({ t: 'warn', nav: 1, x: tr('mg_b_win', { n: wa }) });
    if (rf) out.push({ t: 'warn', nav: 1, x: tr('mg_b_ref', { n: rf }) });
    if (cp) out.push({ t: 'warn', nav: 1, x: tr('mg_b_cmp', { n: cp }) });
  }
  return out;
}

export default function Msgs() {
  const { openLot } = useApp();
  const list = useMessages();
  return (
    <div id="msgs" aria-live="polite">
      {list.length ? (
        <div className="msgs">
          {list.slice(0, 6).map((g, i) => (
            <button key={i} type="button" className={'msg ' + g.t} onClick={() => (g.lot ? openLot(g.lot) : g.nav ? (window.location.href = '/branch') : null)}>
              <Icon name={g.t === 'good' ? 'i-check' : g.t === 'bad' ? 'i-close' : 'i-shield'} /><span>{g.x}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
