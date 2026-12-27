import { useEffect, useRef, useState } from 'react';
import { useApp } from './store.jsx';
import { lsSet } from './lib.js';

const vis = (el) => { if (!el) return false; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
const pick = (sels) => { for (const s of sels || []) { const e = document.querySelector(s); if (vis(e)) return e; } return null; };

export default function Tour() {
  const { tr, setTour, closeSheet, setDrawer, goTab, patchView, openLot, lots, isOpen, view } = useApp();
  const [i, setI] = useState(0), [box, setBox] = useState(null), card = useRef(null), dirRef = useRef(1);
  const firstOpen = () => lots.filter(isOpen).sort((a, b) => a.end - b.end)[0];
  const steps = [
    { k: 0 },
    { k: 1, sel: ['#dnav', '.menu'], pre: () => { closeSheet(); setDrawer(false); if (view.tab !== 'home') goTab('home'); } },
    { k: 2, sel: ['.search'], pre: () => { closeSheet(); patchView({ mode: 'all', org: 'all', cat: 'all', q: '' }); if (view.tab !== 'browse') goTab('browse'); } },
    { k: 3, sel: ['#modes'] },
    { k: 4, sel: ['#list .card'], needLot: true },
    { k: 5, sel: ['#list .card .heart'], needLot: true },
    { k: 6, sel: ['#segs', '.pricebox'], needLot: true, pre: () => { const l = firstOpen(); if (l) openLot(l.id); }, wait: 520 },
    { k: 7, sel: ['.bidbox', '#amt', '.howto'], needLot: true, wait: 80 },
    { k: 8, sel: ['#signin'], pre: () => closeSheet(), wait: 380 },
    { k: 9, sel: ['#langtop', '.menu'] },
    { k: 10 },
  ];
  const end = () => { closeSheet(); lsSet('chereta-tour', '1'); setTour(false); };
  const hasLot = !!firstOpen();
  // run the step: its set-up action, then find and frame the target
  useEffect(() => {
    const st = steps[i]; if (st.needLot && !hasLot) { setI(i + dirRef.current); return undefined; }
    if (st.pre) st.pre();
    let t2; const t1 = setTimeout(() => {
      const el = pick(st.sel); if (el) el.scrollIntoView({ block: el.closest('.sheet') ? 'nearest' : 'center' });
      t2 = setTimeout(() => setBox({ i, el: el ? el.getBoundingClientRect() : null }), el ? 160 : 0);
    }, st.wait || 120);
    return () => { clearTimeout(t1); clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft') go(-1); };
    document.addEventListener('keydown', key, true); return () => document.removeEventListener('keydown', key, true);
  });
  const go = (d) => { dirRef.current = d; setBox(null); const n = i + d; if (n >= steps.length) end(); else setI(Math.max(0, n)); };
  const step = steps[Math.min(i, steps.length - 1)], last = i === steps.length - 1;
  // position the card next to the highlighted element
  const vw = window.innerWidth, vh = window.innerHeight, cw = Math.min(360, vw - 24), r = box && box.i === i ? box.el : null;
  let spot = null, cardStyle = { width: cw, left: Math.round((vw - cw) / 2), top: Math.round(vh / 2 - 110) };
  if (box && box.i === i && r) {
    const pad = 8, L = Math.max(4, r.left - pad), T0 = Math.max(4, r.top - pad), W = Math.min(vw - 8 - L, r.width + pad * 2), Hh = Math.min(vh - 8 - T0, r.height + pad * 2), ch = card.current ? card.current.offsetHeight : 200, below = vh - (T0 + Hh);
    spot = { left: L, top: T0, width: W, height: Hh };
    const y = below >= ch + 16 ? T0 + Hh + 14 : T0 >= ch + 16 ? T0 - ch - 14 : Math.max(12, vh - ch - 12);
    cardStyle = { width: cw, left: Math.round(Math.min(Math.max(12, L + W / 2 - cw / 2), vw - cw - 12)), top: Math.round(y) };
  } else if (card.current) cardStyle.top = Math.max(12, Math.round((vh - card.current.offsetHeight) / 2));
  return (
    <div id="tour" className="tour">
      <div className={'tspot' + (spot ? '' : ' none')} id="tspot" style={spot || {}} />
      <div className="tcard in" id="tcard" role="dialog" aria-live="polite" ref={card} style={{ ...cardStyle, visibility: box && box.i === i ? 'visible' : 'hidden' }} key={i}>
        <div className="tbadge">{tr('tour_step', { n: i + 1, t: steps.length })}</div>
        <h3>{tr('tt' + step.k)}</h3><p>{tr('td' + step.k)}</p>
        <div className="tdots">{steps.map((x, j) => <i key={j} className={j === i ? 'on' : j < i ? 'done' : ''} />)}</div>
        <div className="tbtns">
          {last ? null : <button type="button" className="tskip" onClick={end}>{tr('tour_skip')}</button>}<span className="sp" />
          {i > 0 ? <button type="button" className="tback" onClick={() => go(-1)}>{tr('tour_back')}</button> : null}
          <button type="button" className="tnext" onClick={() => (last ? end() : go(1))}>{last ? tr('tour_done') : tr('tour_next')}</button>
        </div>
      </div>
    </div>
  );
}
