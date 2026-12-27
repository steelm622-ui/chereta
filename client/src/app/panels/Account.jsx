import { useState } from 'react';
import { api } from '../../shared/api.js';
import { useApp } from '../store.jsx';
import { Field, Icon } from '../ui.jsx';
import { PanelShell } from '../shared.jsx';
import { dfmt, fmt, isTin } from '../lib.js';

export default function Account() {
  const { tr, me, role, errMsg, load, toast, closeSheet } = useApp();
  const bd = role === 'bidder', ens = me.entries || [];
  const [p, setP] = useState({ tin: me.tin || '', lic: me.license || '', until: me.licenseUntil ? new Date(me.licenseUntil).toISOString().slice(0, 10) : '' }), [pe, setPe] = useState('');
  const [pw, setPw] = useState({ cur: '', nw: '' }), [we, setWe] = useState({});
  const saveProf = async () => {
    const t = p.tin.trim(); if (t && !isTin(t)) { setPe(tr('e_bad_tin')); return; }
    try { await api.patch('/api/profile', { tin: t, license: p.lic.trim(), licenseUntil: p.until ? Date.parse(p.until + 'T20:59:00Z') : 0 }); setPe(''); toast(tr('pr_ok')); load(); } catch (e) { setPe(errMsg(e)); }
  };
  const savePw = async (ev) => {
    ev.preventDefault();
    if (pw.nw.length < 8) { setWe({ nw: tr('err_pass') }); return; }
    try { await api.post('/api/password', { current: pw.cur, next: pw.nw }); closeSheet(); toast(tr('ac_done')); } catch (e) { setWe({ cur: errMsg(e) }); }
  };
  return (
    <PanelShell title={tr('m_account')} onClose={closeSheet}>
      <ul className="rows"><li><span>{tr('name')}</span><b>{me.name}</b></li><li><span>{tr('ac_user')}</span><b>{me.username}</b></li></ul>
      {bd ? (
        <>
          <h3 className="h-title">{tr('ac_prof')}</h3>
          <Field id="acTin" label={tr('en_tin')} hint={tr('en_tin_hint')} style={{ marginTop: 0 }}><input className="inp" id="acTin" inputMode="numeric" maxLength={10} value={p.tin} onChange={(e) => { setP({ ...p, tin: e.target.value.replace(/\D/g, '') }); setPe(''); }} /></Field>
          <Field id="acLic" label={tr('en_lic')} hint={tr('en_lic_hint')}><input className="inp" id="acLic" maxLength={40} value={p.lic} onChange={(e) => setP({ ...p, lic: e.target.value })} /></Field>
          <Field id="acUntil" label={tr('en_until')} hint={tr('en_until_hint')}><input className="inp" id="acUntil" type="date" value={p.until} onChange={(e) => setP({ ...p, until: e.target.value })} /></Field>
          {pe ? <div className="hint err">{pe}</div> : null}
          <button type="button" className="btn-s" style={{ marginBottom: 14 }} onClick={saveProf}>{tr('pr_save')}</button>
          {me.banUntil ? <div className="st bad"><Icon name="i-close" /><span>{tr('en_banned', { d: dfmt(me.banUntil) })}</span></div> : null}
          {ens.length ? (
            <>
              <h3 className="h-title">{tr('ent_t')}</h3>
              <ul className="rows">{ens.map((e) => <li key={e.id}><span>{e.title}<br /><small>{e.lotId}</small></span><b>{tr('es_' + e.status)}{e.amount ? ' · ' + fmt(e.amount) : ''}</b></li>)}</ul>
            </>
          ) : null}
        </>
      ) : null}
      <h3 className="h-title">{tr('ac_pw')}</h3>
      <form onSubmit={savePw}>
        <Field id="acCur" label={tr('ac_cur')} error={we.cur} style={{ marginTop: 0 }}><input className="inp" id="acCur" type="password" autoComplete="current-password" value={pw.cur} onChange={(e) => { setPw({ ...pw, cur: e.target.value }); setWe({}); }} /></Field>
        <Field id="acNew" label={tr('ac_new')} error={we.nw} hint={tr('pass_rule')}><input className="inp" id="acNew" type="password" autoComplete="new-password" value={pw.nw} onChange={(e) => { setPw({ ...pw, nw: e.target.value }); setWe({}); }} /></Field>
        <button className="btn" type="submit"><Icon name="i-check" /><span>{tr('ac_save')}</span></button>
        <p style={{ marginTop: 14 }}><a className="link" href="/api/me/export" download="my-data.json">{tr('dl_data')}</a></p>
      </form>
    </PanelShell>
  );
}
