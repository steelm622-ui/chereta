import { useState } from 'react';
import { api } from '../../shared/api.js';
import { useApp } from '../store.jsx';
import { Field, Icon } from '../ui.jsx';
import { whoMayNot } from '../../shared/Notice.jsx';
import { BranchBox, PanelShell, licOk, useReqs } from '../shared.jsx';
import { fmt, isTin } from '../lib.js';

// Registration for one lot, in one form: your details, how to pay, what to enter.
export default function Entry({ lotId }) {
  const { tr, me, lotMap, orgMap, settings, errMsg, load, toast, openLot, closeSheet, clock, lang } = useApp(); const reqs = useReqs();
  const l = lotMap[lotId];
  const [f, setF] = useState({ tin: '', lic: me.license || '', until: '', adult: false, doc: '', cpo: '', bank: '', att: false }), [errs, setErrs] = useState({}), [busy, setBusy] = useState(false);
  if (!l) return <PanelShell title={tr('en_t')} onClose={closeSheet} />;
  const r = reqs(l), org = orgMap[l.org] || {}, needTin = r.tin && !isTin(me.tin), needLic = r.lic && !licOk(me, clock), needAdult = r.adult && !me.adult, first = needTin || needLic || needAdult;
  const set = (k) => (e) => { setF({ ...f, [k]: k === 'att' || k === 'adult' ? e.target.checked : k === 'tin' ? e.target.value.replace(/\D/g, '') : e.target.value }); setErrs({ ...errs, [k]: '', form: '' }); };
  const send = async (ev) => {
    ev.preventDefault(); if (busy) return;
    const er = {}, prof = {};
    if (needTin) { if (!isTin(f.tin.trim())) er.tin = tr('e_bad_tin'); else prof.tin = f.tin.trim(); }
    if (needLic) { if (f.lic.trim().length < 3) er.lic = tr('e_need_license'); else prof.license = f.lic.trim(); const u = f.until ? Date.parse(f.until + 'T20:59:00Z') : 0; if (u < clock()) er.until = tr(f.until ? 'e_license_expired' : 'e_until'); else prof.licenseUntil = u; }
    if (needAdult && !f.adult) er.adult = tr('e_need_adult');
    const body = { attest: f.att, adult: f.adult };
    if (!f.att) er.att = tr('e_attest_required');
    if (r.doc) {
      body.docRef = f.doc.trim(); body.cpoNo = f.cpo.trim(); body.cpoBank = f.bank.trim();
      if (body.docRef.length < 4) er.doc = tr('e_bad_reference');
      if (r.sec && body.cpoNo.length < 3) er.cpo = tr('e_bad_cpo_no');
      if (r.sec && body.cpoBank.length < 2) er.bank = tr('e_bad_cpo_bank');
    }
    if (Object.keys(er).length) { setErrs(er); return; }
    setBusy(true);
    try {
      if (Object.keys(prof).length) await api.patch('/api/profile', prof);
      const res = await api.post('/api/lots/' + encodeURIComponent(l.id) + '/entry', body);
      toast(res.status === 'approved' ? tr('en_ok') : tr('en_sent')); await load(); setBusy(false); openLot(l.id);
    } catch (e) {
      setBusy(false); const code = e.code;
      if (code === 'reference_used' || code === 'bad_reference') setErrs({ doc: errMsg(e) }); else if (code === 'need_tin') setErrs({ tin: errMsg(e) }); else setErrs({ form: errMsg(e) });
    }
  };
  return (
    <PanelShell title={tr('en_t')} onClose={closeSheet}>
      <form onSubmit={send} noValidate>
        <p className="note2" style={{ margin: '0 0 12px' }}><b>{l.title}</b> · {l.id}</p>
        {first ? (
          <>
            <h3 className="h-title" style={{ marginTop: 0 }}>1. {tr('en_s1')}</h3>
            {needTin ? <Field id="enTin" label={tr('en_tin')} hint={tr('en_tin_hint')} error={errs.tin}><input className="inp" id="enTin" inputMode="numeric" maxLength={10} value={f.tin} onChange={set('tin')} /></Field> : null}
            {needLic ? <Field id="enLic" label={tr('en_lic')} hint={tr('en_lic_hint')} error={errs.lic}><input className="inp" id="enLic" maxLength={40} value={f.lic} onChange={set('lic')} /></Field> : null}
            {needLic ? <Field id="enUntil" label={tr('en_until')} hint={tr('en_until_hint')} error={errs.until}><input className="inp" id="enUntil" type="date" value={f.until} onChange={set('until')} /></Field> : null}
            {needAdult ? <><label className="chk"><input type="checkbox" checked={f.adult} onChange={set('adult')} /> <span>{tr('en_adult')}</span></label>{errs.adult ? <div className="hint err">{errs.adult}</div> : null}</> : null}
          </>
        ) : null}
        {r.doc ? (
          <>
            <h3 className="h-title" style={first ? undefined : { marginTop: 0 }}>{first ? '2' : '1'}. {tr('en_s2')}</h3>
            <p className="note2" style={{ margin: '0 0 8px' }}>{tr(r.sec ? 'en_d' : 'en_d0', { n: fmt(settings.docFee), s: fmt(r.sec), p: l.secPct })}</p>
            <BranchBox org={org} viewOverride={l.view} />
            <h3 className="h-title">{first ? '3' : '2'}. {tr('en_s3')}</h3>
            <Field id="enDoc" label={tr('en_doc')} hint={tr('en_doc_hint')} error={errs.doc}><input className="inp" id="enDoc" maxLength={40} autoComplete="off" value={f.doc} onChange={set('doc')} /></Field>
            {r.sec ? <div className="two2">
              <Field id="enCpo" label={tr('en_cpo')} hint={tr('en_cpo_hint')} error={errs.cpo}><input className="inp" id="enCpo" maxLength={40} autoComplete="off" value={f.cpo} onChange={set('cpo')} /></Field>
              <Field id="enBank" label={tr('en_bank')} error={errs.bank}><input className="inp" id="enBank" maxLength={60} autoComplete="off" value={f.bank} onChange={set('bank')} /></Field>
            </div> : null}
          </>
        ) : <p className="note2">{tr('en_special_d')}</p>}
        <label className="chk"><input type="checkbox" id="enAtt" checked={f.att} onChange={set('att')} /> <span>{tr('en_att2')}<small style={{ display: 'block', opacity: .75, marginTop: 4 }}>{whoMayNot(lang)}</small></span></label>
        {errs.att ? <div className="hint err">{errs.att}</div> : null}
        {r.doc ? <p className="note2">{tr('en_next')}</p> : null}
        {errs.form ? <div className="hint err" role="alert">{errs.form}</div> : null}
        <button className={'btn' + (busy ? ' busy' : '')} type="submit" disabled={busy}><Icon name="i-check" /><span>{r.doc ? tr('en_send') : tr('en_special_go')}</span></button>
      </form>
    </PanelShell>
  );
}
