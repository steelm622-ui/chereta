import { useState } from 'react';
import { api } from '../../shared/api.js';
import { useApp } from '../store.jsx';
import { Field, Icon, Seg, useShake } from '../ui.jsx';
import { PanelShell } from '../shared.jsx';
import { phoneDigits, phoneOk, phoneShow } from '../lib.js';

export default function Auth({ mode: m0, note, after }) {
  const { tr, errMsg, load, closeSheet, toast, openLot } = useApp();
  const [mode, setMode] = useState(m0), [f, setF] = useState({ name: '', phone: '', user: '', pass: '' }), [errs, setErrs] = useState({}), [busy, setBusy] = useState(false), [needCode, setNeed] = useState(false), [code, setCode] = useState('');
  const [shake, trig] = useShake();
  const set = (k) => (e) => { setF({ ...f, [k]: k === 'phone' ? phoneShow(e.target.value) : e.target.value }); setErrs({ ...errs, [k]: '', form: '' }); };
  const fail = (k, msg) => { setErrs({ [k]: msg }); trig(); };
  const go = async (ev) => {
    ev.preventDefault(); if (busy) return;
    let p;
    if (mode === 'reg') {
      const nm = f.name.trim();
      if (nm.length < 2) return fail('name', tr('err_name'));
      if (!phoneOk(f.phone)) return fail('phone', tr('err_phone'));
      if (f.pass.length < 8) return fail('pass', tr('err_pass'));
      p = api.post('/api/register', { name: nm, phone: phoneDigits(f.phone), password: f.pass });
    } else {
      if (!f.user.trim()) return fail('user', tr('err_user'));
      if (!f.pass) return fail('pass', tr('err_user'));
      p = api.post('/api/login', { identifier: f.user.trim(), password: f.pass, code: needCode ? code.replace(/\s/g, '') : undefined });
    }
    setBusy(true);
    try {
      const r = await p;
      if (r.user.role === 'branch' || r.user.role === 'admin') { window.location.href = r.user.role === 'admin' ? '/admin' : '/branch'; return; }
      const st = await load(); setBusy(false);
      toast(tr('welcome') + ', ' + String(r.user.name || '').split(' ')[0]);
      const role = st && st.me ? st.me.role : r.user.role;
      if (role === 'branch') window.location.href = '/branch'; else if (role === 'admin') window.location.href = '/admin'; else if (after) openLot(after); else closeSheet();
    } catch (e) { setBusy(false); if (e && e.code === 'need_code') { setNeed(true); setErrs({}); } else fail(needCode ? 'code' : 'pass', errMsg(e)); }
  };
  return (
    <PanelShell title={mode === 'reg' ? tr('a_reg') : tr('a_in')} onClose={closeSheet}>
      <form onSubmit={go} noValidate>
        {note ? <div className="st good" style={{ marginBottom: 6 }}><Icon name="i-lock" /><span>{note}</span></div> : null}
        <Seg className="two" options={[['reg', tr('a_reg')], ['in', tr('a_in')]]} value={mode} onChange={(v) => { setMode(v); setErrs({}); }} />
        {mode === 'reg' ? (
          <>
            <Field id="authName" label={tr('name')} error={errs.name}><input className={'inp' + (errs.name && shake ? ' shake' : '')} id="authName" autoComplete="name" maxLength={60} value={f.name} onChange={set('name')} /></Field>
            <Field id="authPhone" label={tr('phone')} error={errs.phone} hint={tr('ph_hint')}><div className={'phone' + (errs.phone && shake ? ' shake' : '')} id="phonebox"><span>+251</span><input id="authPhone" inputMode="tel" autoComplete="tel-national" placeholder="9XX XXX XXX" value={f.phone} onChange={set('phone')} /></div></Field>
            <Field id="authPass" label={tr('pass_new')} error={errs.pass}><input className={'inp' + (errs.pass && shake ? ' shake' : '')} id="authPass" type="password" autoComplete="new-password" maxLength={100} value={f.pass} onChange={set('pass')} /></Field>
            <button className={'btn' + (busy ? ' busy' : '')} type="submit" disabled={busy}><Icon name="i-shield" /><span>{tr('go_reg')}</span></button>
          </>
        ) : (
          <>
            <Field id="authUser" label={tr('username')} error={errs.user}><input className={'inp' + (errs.user && shake ? ' shake' : '')} id="authUser" autoComplete="username" inputMode="text" placeholder="09XX XXX XXX" autoCapitalize="none" maxLength={60} value={f.user} onChange={set('user')} /></Field>
            <Field id="authPass" label={tr('pass')} error={errs.pass}><input className={'inp' + (errs.pass && shake ? ' shake' : '')} id="authPass" type="password" autoComplete="current-password" maxLength={100} value={f.pass} onChange={set('pass')} /></Field>
            {needCode ? <Field id="authCode" label={tr('code_lbl')} error={errs.code}><input className="inp" id="authCode" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></Field> : null}
            <button className={'btn' + (busy ? ' busy' : '')} type="submit" disabled={busy}><Icon name="i-shield" /><span>{tr('go_in')}</span></button>
            
            <p className="note2"><button type="button" className="link" onClick={() => { setMode('reg'); setErrs({}); }}>{tr('no_account')}</button></p>
          </>
        )}
      </form>
    </PanelShell>
  );
}
