/** @jsxImportSource ./i18n */
import React, { useState } from 'react';
import { api, em, Modal, F } from './ui.jsx';

// Two-step sign-in setup (authenticator app). `forced` = shown alone because the Commission requires it.
export default function TwoFactor({ enabled, forced, onDone, onCancel }) {
  const [pw, setPw] = useState(''), [code, setCode] = useState(''), [sec, setSec] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const run = (fn) => async (e) => { e.preventDefault(); setBusy(true); setErr(''); try { await fn(); } catch (x) { setErr(em(x)); } setBusy(false); };
  const body = (() => {
    const cancel = forced ? null : <button type="button" className="btn ghost" onClick={onCancel}>Back</button>;
    if (enabled) return <form onSubmit={run(async () => { await api.post('/api/2fa/disable', { password: pw, code }); onDone('Two-step sign-in is off'); })}>
      <p>It is ON for your account.</p>
      <F id="tp" label="Password"><input className="inp" id="tp" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></F>
      <F id="tc" label="Code from the app"><input className="inp" id="tc" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></F>
      <div className="err" role="alert">{err}</div><div className="mbtns">{cancel}<button className="btn danger" disabled={busy}>Turn off</button></div></form>;
    if (!sec) return <form onSubmit={run(async () => setSec(await api.post('/api/2fa/setup', { password: pw })))}>
      {forced ? <p className="note">The Commission requires two-step sign-in for staff. Set it up once; it takes a minute.</p> : null}
      <p>Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or similar). Then confirm your password to get your key.</p>
      <F id="tp" label="Your password"><input className="inp" id="tp" type="password" autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></F>
      <div className="err" role="alert">{err}</div><div className="mbtns">{cancel}<button className="btn" disabled={busy || !pw}>Continue</button></div></form>;
    return <form onSubmit={run(async () => { await api.post('/api/2fa/enable', { code }); onDone('Two-step sign-in is on'); })}>
      <p>In the app choose "Add account", then "Enter a setup key". Type this key (spaces do not matter), and keep it safe:</p>
      <pre className="cred" style={{ userSelect: 'all', wordBreak: 'break-all' }}>{sec.secret.match(/.{1,4}/g).join(' ')}</pre>
      <F id="tc" label="Then type the 6-digit code the app shows"><input className="inp" id="tc" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></F>
      <div className="err" role="alert">{err}</div><div className="mbtns"><button className="btn" disabled={busy || code.replace(/\s/g, '').length !== 6}>Turn on</button></div></form>;
  })();
  return <Modal title="Two-step sign-in" onClose={onCancel || (() => {})} lock={forced}>{body}</Modal>;
}
