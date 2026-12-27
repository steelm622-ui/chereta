import { useEffect, useRef, useState } from 'react';
import { useApp, useNow } from './store.jsx';
import { fmt, logoURL, shortTime, H, parts, pad, hueOf, monoOf } from './lib.js';

export function Icon({ name, className }) {
  return <svg className={'ic' + (className ? ' ' + className : '')}><use href={'#' + name} /></svg>;
}

// Sliding segmented control. options: [[value, label], ...]
export function Seg({ options, value, onChange, className, id }) {
  const i = Math.max(0, options.findIndex((o) => o[0] === value));
  return (
    <div className={'seg-ctl' + (options.length === 2 ? ' two' : '') + (className ? ' ' + className : '')} id={id}>
      <i style={{ transform: `translateX(${i * 100}%)` }} />
      {options.map(([v, label]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{label}</button>)}
    </div>
  );
}

// Money that counts up/down when it changes (as in the original)
export function Price({ value, ...rest }) {
  const [shown, setShown] = useState(value), [bump, setBump] = useState(false), prev = useRef(value);
  useEffect(() => {
    const from = prev.current, to = value; prev.current = value;
    if (from === to) return undefined;
    let raf; const t0 = performance.now(); setBump(true);
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(from + (to - from) * e));
      if (k < 1) raf = requestAnimationFrame(step); else setTimeout(() => setBump(false), 250);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <b className={bump ? 'bump' : ''} {...rest}>{fmt(shown)}</b>;
}

export function TimeLeft({ end, status }) {
  const { tr, lang } = useApp();
  const now = useNow(), left = end - now, closed = status !== 'open' || left <= 0;
  return <div className={'time' + (!closed && left < H ? ' hot' : '')}><Icon name="i-clock" /><span>{closed ? tr('closed') : shortTime(left, tr, lang)}</span></div>;
}

export function OrgTag({ lot }) {
  const { orgMap } = useApp(); const o = orgMap[lot.org]; if (!o) return null;
  return <>{o.logo ? <img className="olgs" alt="" src={logoURL(o.id, o.logo)} /> : null}{o.name}</>;
}

export function ModePill({ mode }) {
  const { tr } = useApp();
  return mode === 'live' ? <span className="pill live">{tr('live').toUpperCase()}</span> : <span className="pill sealed"><Icon name="i-lock" />{tr('sealed').toUpperCase()}</span>;
}

export function Mono({ name, extra }) { return <span className="mono">{monoOf(name || '?')}{extra}</span>; }
export { hueOf };

// Labelled input with a hint and an inline error under it
export function Field({ id, label, hint, error, children, style }) {
  return (
    <div className="field" style={style}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
      {error ? <div className="hint err" role="alert">{error}</div> : hint ? <div className="hint">{hint}</div> : null}
    </div>
  );
}

// A destructive action asks "Are you sure?" with a clear Yes / No instead of a hidden second tap.
export function Confirm({ label, question, yes, no, onYes, className, disabled }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button type="button" className={className} disabled={disabled} onClick={() => setAsk(true)}>{label}</button>;
  return (
    <span className="confirm" role="alertdialog" aria-label={question}>
      <small>{question}</small>
      <button type="button" className="rm" onClick={() => { setAsk(false); onYes(); }}>{yes}</button>
      <button type="button" className="okb" onClick={() => setAsk(false)}>{no}</button>
    </span>
  );
}

export function Empty({ icon, title, text }) {
  return <div className="empty">{icon ? <Icon name={icon} /> : null}{title ? <h4>{title}</h4> : null}{text ? <p>{text}</p> : null}</div>;
}

// Re-triggers the CSS "shake" animation on invalid input
export function useShake() {
  const [on, setOn] = useState(false);
  const trigger = () => { setOn(false); requestAnimationFrame(() => setOn(true)); setTimeout(() => setOn(false), 600); };
  return [on, trigger];
}

export { parts, pad };
