import { useApp } from './store.jsx';

export function bankRows(o) {
  return [['bk_bank', o.bank], ['bk_acct', o.account], ['bk_holder', o.holder], ['bk_cpo', o.cpo], ['bk_addr', o.address], ['bk_phone', o.phone], ['bk_view', o.view]].filter((r) => r[1]);
}

// Where to pay: the branch's bank and office details
export function BranchBox({ org, viewOverride }) {
  const { tr } = useApp();
  let r = bankRows(org || {});
  if (viewOverride) r = r.filter((x) => x[0] !== 'bk_view').concat([['bk_view', viewOverride]]);
  return (
    <>
      <h3 className="h-title">{tr('bk_t')}</h3>
      {r.length ? <ul className="rows">{r.map((x) => <li key={x[0]}><span>{tr(x[0])}</span><b>{x[1]}</b></li>)}</ul> : <p className="note2">{tr('bk_none')}</p>}
    </>
  );
}

export const licOk = (me, clock) => !!me.license && me.licenseUntil > clock();

// What does this lot need from a bidder
export function useReqs() {
  // decided by the server for every lot (Art. 6(5) and 10(1) of the directive)
  return (l) => ({ doc: !!l.need.doc, sec: l.security, tin: !!l.need.tin, lic: !!l.need.license, adult: !!l.need.adult });
}

// Shell of every sheet panel: grab handle, close button, title
export function PanelShell({ title, children, onClose }) {
  const { tr } = useApp();
  return (
    <>
      <div className="grab" id="grab"><i /></div>
      <button type="button" className="x" aria-label={tr('close')} onClick={onClose}><svg className="ic"><use href="#i-close" /></svg></button>
      <h2 className="ptitle">{title}</h2>
      {children}
    </>
  );
}
