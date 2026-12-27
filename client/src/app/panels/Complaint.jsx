import { useState } from 'react';
import { api } from '../../shared/api.js';
import { useApp } from '../store.jsx';
import { Field, Icon } from '../ui.jsx';
import { PanelShell } from '../shared.jsx';

// A bidder complains about a closed lot
export function Complaint({ lotId }) {
  const { tr, lotMap, settings, errMsg, load, toast, openLot, closeSheet } = useApp();
  const [body, setBody] = useState(''), [err, setErr] = useState('');
  const send = async () => {
    if (body.trim().length < 5) { setErr(tr('cm_short')); return; }
    try { await api.post('/api/lots/' + encodeURIComponent(lotId) + '/complaint', { body: body.trim() }); toast(tr('cm_sent')); await load(); openLot(lotId); } catch (e) { setErr(errMsg(e)); }
  };
  const l = lotMap[lotId];
  return (
    <PanelShell title={tr('cm_t')} onClose={closeSheet}>
      <p className="note2" style={{ margin: '0 0 12px' }}>{tr('cm_d', { n: settings.complaintDays })}</p>
      <Field id="cmBody" label={l ? l.title : ''} error={err}><textarea className="inp ta" id="cmBody" maxLength={1000} value={body} onChange={(e) => { setBody(e.target.value); setErr(''); }} /></Field>
      <button type="button" className="btn" onClick={send}><Icon name="i-check" /><span>{tr('cm_send')}</span></button>
    </PanelShell>
  );
}

