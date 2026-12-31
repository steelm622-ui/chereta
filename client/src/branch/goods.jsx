import React, { useEffect, useState } from 'react';
import { useB, api, G, money, Fd, Txt, Cash, Sel, Kv, Tag, Empty, Dialog, Ask, Ico, errText, hit } from './ui.jsx';
import { noteText } from '../shared/notes.js';
import { GateDoc, ReceiptDoc, goodsRows } from './docs.jsx';
const NOT_AUCTIONED = { precious: ['sent to National Bank', 'ወደ ብሔራዊ ባንክ'], currency: ['sent to National Bank', 'ወደ ብሔራዊ ባንክ'], heritage: ['sent to heritage authority', 'ወደ ቅርስ ባለሥልጣን'] };

export const blank = { grp: '', title: '', desc: '', src: 'seized', ref: '', ownerName: '', ownerTin: '', qty: '1', unit: 'pcs', condition: '', spec: {}, handling: 'normal', expires: '', warehouse: '', shelf: '', nbeRef: '', receivedFrom: '', cif: 0, dutytax: 0, fob: 0, market: 0 };
export const fromGoods = (g) => ({ ...blank, ...g, qty: String(g.qty), expires: g.expiresAt ? new Date(g.expiresAt).toISOString().slice(0, 10) : '' });
export const toBody = (f) => ({ ...f, expiresAt: f.expires ? Date.parse(f.expires + 'T12:00:00Z') : 0 });
export function checkGoods(f, t) {
  const e = {};
  if (!f.grp) e.grp = t('Choose the kind of goods.', 'የዕቃውን ዓይነት ይምረጡ።'); if (f.title.trim().length < 2) e.title = t('Write the name of the goods (at least 2 letters).', 'የዕቃውን ስም ይጻፉ (ቢያንስ 2 ፊደል)።'); if (!(Number(f.qty) > 0)) e.qty = t('Enter the quantity.', 'ብዛት ያስገቡ።'); if (!f.condition) e.condition = t('Choose the condition.', 'ይዞታውን ይምረጡ።'); if (f.ownerTin && !/^\d{10}$/.test(f.ownerTin)) e.ownerTin = t('A TIN has 10 digits.', '10 አሃዝ መሆን አለበት።');
  return e;
}
export const opts = (m, lang) => Object.keys(m).map((k) => [k, m[k][lang === 'am' ? 1 : 0]]);

export function GoodsFields({ f, set, errs, place, forSale }) {
  const { t, lang } = useB(), am = lang === 'am';
  return (
    <>
      <Sel id="gGrp" label={t('Kind of goods', 'የዕቃው ዓይነት')} err={errs.grp} v={f.grp} set={(v) => set({ grp: v, handling: v === 'livestock' ? 'livestock' : f.handling })} options={[['', t('Choose', 'ይምረጡ')], ...G.GROUPS.filter((g) => !(forSale && NOT_AUCTIONED[g[0]])).map((g) => [g[0], g[am ? 2 : 1] + (NOT_AUCTIONED[g[0]] ? (am ? ' (አይሸጥም — ' + NOT_AUCTIONED[g[0]][1] + ')' : ' (not auctioned — ' + NOT_AUCTIONED[g[0]][0] + ')') : '')])]} />
      <Txt id="gTitle" label={t('Name of the goods', 'የዕቃው ስም')} err={errs.title} v={f.title} set={(v) => set({ title: v })} ph={t('e.g. Toyota Hilux 2016', 'ለምሳሌ፦ ቶዮታ ሃይሉክስ 2016')} />
      <div className="g3">
        <Txt id="gQty" label={t('Quantity', 'ብዛት')} err={errs.qty} mode="decimal" v={f.qty} set={(v) => set({ qty: v.replace(/[^\d.]/g, '') })} />
        <Sel id="gUnit" label={t('Unit', 'መለኪያ')} v={f.unit} set={(v) => set({ unit: v })} options={[...G.UNITS.map((u) => [u[0], u[am ? 2 : 1]]), ...(G.UNITS.some((u) => u[0] === f.unit) ? [] : [[f.unit, f.unit]])]} />
        <Sel id="gCond" label={t('Condition', 'ይዞታ')} err={errs.condition} v={f.condition} set={(v) => set({ condition: v })} options={[['', t('Choose', 'ይምረጡ')], ...opts(G.CONDITION, lang)]} />
      </div>
      <div className="g2">{G.specFor(f.grp).map((k) => <Txt key={k} id={'sp' + k} max={60} label={G.specName(k, lang)} v={f.spec[k] || ''} set={(v) => set({ spec: { ...f.spec, [k]: v } })} />)}</div>
      <div className="g2">
        <Sel id="gSrc" label={t('Why customs has it', 'ወደ ጉምሩክ የገባበት ምክንያት')} v={f.src === 'uncleared' ? 'abandoned' : f.src} set={(v) => set({ src: v })} options={[['seized', t('Confiscated', 'የተወረሰ')], ['abandoned', t('Abandoned or not cleared in time', 'የተተወ ወይም በጊዜው ያልወጣ')]]} />
        <Txt id="gRef" max={60} label={f.src === 'seized' ? t('Final confiscation decision no.', 'የመጨረሻ የውርስ ውሳኔ ቁጥር') : t('Declaration no.', 'የዲክላራሲዮን ቁጥር')} err={errs.ref} hint={f.src === 'seized' ? t('Needed before the goods can be sold.', 'ዕቃው ከመሸጡ በፊት ያስፈልጋል።') : ''} v={f.ref} set={(v) => set({ ref: v })} />
        <Txt id="gOwn" max={80} label={t('Owner or importer', 'ባለቤት ወይም አስመጪ')} hint={t('Not public. The owner cannot bid on these goods.', 'ለሕዝብ አይታይም። ባለቤቱ በዚህ ዕቃ ላይ መጫረት አይችልም።')} v={f.ownerName} set={(v) => set({ ownerName: v })} />
        <Txt id="gOwnT" max={10} mode="numeric" label={t("Owner's TIN, if known", 'የባለቤቱ የግብር ከፋይ ቁጥር (ካለ)')} err={errs.ownerTin} v={f.ownerTin} set={(v) => set({ ownerTin: v.replace(/\D/g, '') })} />
      </div>
      {f.grp === 'precious' ? <Txt id="gNbe" max={60} label={t('National Bank letter refusing it (only if it is to be sold)', 'ብሔራዊ ባንክ እንደማይረከብ ያረጋገጠበት ደብዳቤ (ለሽያጭ ብቻ)')} v={f.nbeRef} set={(v) => set({ nbeRef: v })} /> : null}
      {place ? <div className="g2">
        <Txt id="gWh" max={60} label={t('Warehouse', 'መጋዘን')} v={f.warehouse} set={(v) => set({ warehouse: v })} /><Txt id="gSh" max={60} label={t('Shelf or place', 'መደርደሪያ ወይም ቦታ')} v={f.shelf} set={(v) => set({ shelf: v })} />
        <Sel id="gHan" label={t('Special care', 'ልዩ ጥንቃቄ')} v={f.handling} set={(v) => set({ handling: v })} options={opts(G.HANDLING, lang)} />
        <Fd id="gExp" label={t('Expiry date, if any', 'የአገልግሎት ማብቂያ (ካለ)')}><input className="inp" id="gExp" type="date" value={f.expires} onChange={(e) => set({ expires: e.target.value })} /></Fd>
      </div> : null}
      <Txt id="gDesc" area max={1000} label={t('Anything else bidders should know', 'ሌላ ተጨማሪ መግለጫ')} v={f.desc} set={(v) => set({ desc: v })} />
    </>
  );
}

export function Receive({ g }) {
  const { t, lang, w, go, open, toast, reload } = useB(), last = w.goods[0] || {};
  const [f, setF] = useState(g ? fromGoods(g) : { ...blank, warehouse: last.warehouse || '' }), [errs, setErrs] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const set = (p) => { setF((x) => ({ ...x, ...p })); setErrs({}); };
  const save = async (e) => {
    e.preventDefault(); const er = checkGoods(f, t); if (Object.keys(er).length) { setErrs(er); setErr(t('Check the red fields above.', 'ከላይ በቀይ የተመለከቱትን ያርሙ።')); return; }
    setBusy(true); setErr('');
    try {
      if (g) { await api.patch('/api/goods/' + g.id, toBody(f)); await reload(); toast(t('Saved', 'ተመዝግቧል')); go('store', g.id); return; }
      const r = await api.post('/api/goods', toBody(f)); const d = await api.get('/api/goods/' + r.id); await reload(); toast(t('Registered as ', 'በዚህ ኮድ ተመዝግቧል፦ ') + r.no); go('store', r.id); open(<ReceiptDoc g={d.goods} />);
    } catch (x) { setErr(errText(x, lang)); setBusy(false); }
  };
  return (
    <form className="panel form" onSubmit={save} noValidate>
      <GoodsFields f={f} set={set} errs={errs} place />
      {g ? null : <Txt id="gFrom" max={80} label={t('Brought by (person or office)', 'ያስረከበው (ሰው ወይም ክፍል)')} v={f.receivedFrom} set={(v) => set({ receivedFrom: v })} />}
      <details className="more-opts"><summary>{t('Values for pricing (can be added later)', 'ለዋጋ አወሳሰን መረጃ (በኋላም ሊሞላ ይችላል)')}</summary><div className="g2"><Cash id="gCif" label="CIF (ETB)" v={f.cif} set={(v) => set({ cif: v })} /><Cash id="gDt" label={t('Duty and tax total (ETB)', 'የቀረጥና ታክስ ድምር (ብር)')} v={f.dutytax} set={(v) => set({ dutytax: v })} /><Cash id="gFob" label="FOB (ETB)" v={f.fob} set={(v) => set({ fob: v })} /><Cash id="gMk" label={t('Local market price (ETB)', 'የአካባቢ የገበያ ዋጋ (ብር)')} v={f.market} set={(v) => set({ market: v })} /></div></details>
      <div className="fe" role="alert">{err}</div>
      <div className="wbtn"><button type="button" className="btn ghost" onClick={() => go('store', g && g.id)}>{t('Back', 'ተመለስ')}</button><button className="btn" disabled={busy}>{g ? t('Save changes', 'ለውጡን መዝግብ') : t('Register and print receipt', 'መዝግብና ደረሰኝ አትም')}</button></div>
    </form>
  );
}

export function goodsState(g, t) {
  if (g.status === 'out') return ['ok', t('Left the warehouse', 'ከመጋዘን ወጥቷል')]; if (g.hold) return ['bad', t('Legal hold', 'በሕግ እገዳ')]; if (g.status === 'listed') return ['', t('On sale', 'በሽያጭ ላይ')]; if (g.status === 'moving') return ['gold', t('To be handed over', 'ለርክክብ የተዘጋጀ')];
  if (g.lotStatus === 'unsold') return ['gold', t('Did not sell, sell again', 'አልተሸጠም፣ እንደገና ይሸጥ')]; return ['gold', t('In the warehouse', 'በመጋዘን ያለ')];
}
export const urgent = (g, now) => g.status === 'stored' && !g.hold && (['perishable', 'livestock', 'dangerous'].includes(g.handling) || (g.expiresAt && g.expiresAt - now < 60 * 86400000));
const canSell = (g) => g.status === 'stored' && !g.hold && !['currency', 'heritage'].includes(g.grp) && (g.grp !== 'precious' || g.nbeRef);

export function Store({ id }) {
  const { t, lang, w, go, can, day } = useB(); const [q, setQ] = useState(''), [st, setSt] = useState('in');
  if (id) return <Item id={Number(id)} />;
  const F = { in: (g) => g.status !== 'out', stored: (g) => g.status === 'stored' && !g.hold, urgent: (g) => urgent(g, w.now), hold: (g) => !!g.hold && g.status !== 'out', moving: (g) => g.status === 'moving', out: (g) => g.status === 'out' };
  const rows = w.goods.filter((g) => F[st](g) && hit(q, g.no, g.title, g.ref, g.ownerName, g.warehouse, g.shelf, JSON.stringify(g.spec)));
  return (
    <>
      <div className="tbar"><input className="inp" type="search" placeholder={t('Search name, code, chassis, shelf...', 'በስም፣ በኮድ፣ በሻንሲ፣ በቦታ ይፈልጉ...')} aria-label={t('Search', 'ፈልግ')} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="inp" style={{ maxWidth: 230 }} aria-label={t('Filter', 'አጣራ')} value={st} onChange={(e) => setSt(e.target.value)}>{[['in', t('All in the warehouse', 'በመጋዘን ያሉ በሙሉ')], ['stored', t('Ready to sell or transfer', 'ለመሸጥ ወይም ለማስተላለፍ የተዘጋጁ')], ['urgent', t('Urgent', 'አስቸኳይ')], ['hold', t('Legal hold', 'በሕግ እገዳ')], ['moving', t('To be handed over', 'ለርክክብ የተዘጋጁ')], ['out', t('Left the warehouse', 'የወጡ')]].map(([k, l]) => <option key={k} value={k}>{l + ' (' + w.goods.filter(F[k]).length + ')'}</option>)}</select>
        {can('store', 'sales') ? <button className="btn" onClick={() => go('receive')}>{t('Receive goods', 'ዕቃ ተረከብ')}</button> : null}</div>
      {rows.length ? rows.map((g) => { const s = goodsState(g, t); return (
        <div className={'it' + (urgent(g, w.now) ? ' red' : '')} key={g.id}><div className="m"><h4>{g.title} <Tag c={s[0]}>{s[1]}</Tag> {urgent(g, w.now) ? <Tag c="bad">{t('Urgent', 'አስቸኳይ')}</Tag> : null}</h4><div className="meta">{g.no} · {money(g.qty)} {G.unitName(g.unit, lang)} · {G.srcName(g.src, lang)}{g.warehouse || g.shelf ? <> · <b>{[g.warehouse, g.shelf].filter(Boolean).join(' / ')}</b></> : null} · {t('since ', 'ከ') + day(g.createdAt)}</div></div>
          <div className="acts"><button onClick={() => go('store', g.id)}>{t('Open', 'ክፈት')}</button>{canSell(g) && can('sales') ? <button className="p" onClick={() => go('sell', g.id)}>{g.lotStatus === 'unsold' ? t('Sell again', 'እንደገና ሽጥ') : t('Sell', 'ሽጥ')}</button> : null}</div></div>); })
        : <Empty>{w.goods.length ? t('Nothing matches.', 'የተገኘ የለም።') : t('No goods registered yet. Start with "Receive goods".', 'የተመዘገበ ዕቃ የለም። "ዕቃ ተረከብ" በሚለው ይጀምሩ።')}</Empty>}
    </>
  );
}

const LOG = { in: ['Received', 'ገቢ ሆኗል'], edit: ['Details changed', 'መረጃ ተስተካክሏል'], move: ['Moved', 'ቦታ ተቀይሯል'], count: ['Counted', 'ተቆጥሯል'], hold: ['Legal hold', 'በሕግ ታግዷል'], release: ['Hold lifted', 'እገዳ ተነስቷል'], sale: ['Put on sale', 'ለሽያጭ ቀርቧል'], back: ['Back in stock', 'ወደ ክምችት ተመልሷል'], decide: ['Disposal decided', 'የአወጋገድ ውሳኔ'], out: ['Left the warehouse', 'ከመጋዘን ወጥቷል'] };
function Item({ id }) {
  const { t, lang, w, go, open, can, dayTime } = useB(); const [d, setD] = useState(null);
  const cur = w.goods.find((g) => g.id === id);
  useEffect(() => { api.get('/api/goods/' + id).then(setD, () => go('store')); }, [id, w]); // eslint-disable-line
  if (!d || !cur) return <p className="note">...</p>;
  const g = d.goods, s = goodsState(g, t), mgr = can(), disp = d.disposals.find((x) => x.status === 'open'), free = g.status === 'stored', done = d.disposals.find((x) => x.status === 'done');
  const post = (u, b) => api.post(u, b);
  const count = () => open(<Ask title={t('Count the goods', 'ዕቃውን ቁጠር')} text={t('Count what is really there. The register is not shown so the count stays honest.', 'በመጋዘን ያለውን ይቁጠሩ። ቆጠራው ትክክል እንዲሆን የመዝገቡ ብዛት አይታይም።')} ok={t('Save count', 'ቆጠራውን መዝግብ')} fields={[{ k: 'qty', label: t('Counted quantity', 'የተቆጠረ ብዛት') + ' (' + G.unitName(g.unit, lang) + ')', mode: 'decimal' }, { k: 'note', label: t('Note', 'ማስታወሻ') }]} run={(f) => post('/api/goods/' + id + '/count', f)} />);
  const hold = () => open(g.hold ? <Ask title={t('Lift the legal hold', 'እገዳውን አንሳ')} text={g.hold} ok={t('Lift hold', 'እገዳውን አንሳ')} fields={[{ k: 'ref', label: t('Letter or court file number', 'የደብዳቤ ወይም የፍርድ ቤት መዝገብ ቁጥር') }]} run={(f) => post('/api/goods/' + id + '/hold', { ...f, release: true })} /> : <Ask title={t('Put under legal hold', 'በሕግ እገዳ ሥር አድርግ')} text={t('Use this when there is an appeal, a court case or a debt claim. The goods cannot be sold or transferred until the hold is lifted.', 'ይግባኝ፣ የፍርድ ቤት ክርክር ወይም የዕዳ እገዳ ሲኖር ይጠቀሙ። እገዳው እስኪነሳ ዕቃው አይሸጥም፣ አይተላለፍም።')} ok={t('Hold', 'አግድ')} danger fields={[{ k: 'reason', label: t('Reason', 'ምክንያት') }, { k: 'ref', label: t('Letter or file number', 'የደብዳቤ ወይም የመዝገብ ቁጥር') }]} run={(f) => post('/api/goods/' + id + '/hold', f)} />);
  const hand = () => open(<Ask title={disp.kind === 'destroy' ? t('Record the destruction', 'ማውደሙን መዝግብ') : t('Hand over the goods', 'ዕቃውን አስረክብ')} ok={t('Record and print', 'መዝግብና አትም')} fields={[{ k: 'receiver', label: disp.kind === 'destroy' ? t('Carried out by, how and where', 'ያከናወነው፣ ዘዴውና ቦታው') : t('Name of the person receiving', 'የተረካቢው ስም') }, { k: 'plate', label: t('Vehicle plate', 'የተሽከርካሪ ሰሌዳ ቁጥር') }]} run={async (f) => { await post('/api/disposals/' + disp.id + '/done', f); return f; }} done={(f) => open(gate(f.receiver, f.plate, w.now, disp.ref))} />);
  const gate = (person, plate, date, ref) => <GateDoc no={g.no} person={person} plate={plate} date={date} ref={ref} by="" place={[g.warehouse, g.shelf].filter(Boolean).join(' / ')} items={[[g.title, money(g.qty) + ' ' + G.unitName(g.unit, lang)]]} />;
  return (
    <>
      <button className="lnk" onClick={() => go('store')}>← {t('All goods', 'ሁሉም ዕቃዎች')}</button>
      <div className="two" style={{ marginTop: 8 }}>
        <div>
          <div className="panel"><h3>{g.title} <Tag c={s[0]}>{s[1]}</Tag></h3>
            {g.hold ? <div className="warnb bad">{t('Legal hold: ', 'እገዳ፦ ') + g.hold}</div> : null}
            {g.countedAt && g.countedQty !== g.qty ? <div className="warnb bad">{t(`The last count found ${money(g.countedQty)}, the register says ${money(g.qty)}. Report the difference.`, `በመጨረሻው ቆጠራ ${money(g.countedQty)} ተገኝቷል፤ በመዝገብ ${money(g.qty)} ነው። ልዩነቱን ሪፖርት ያድርጉ።`)}</div> : null}
            {disp ? <div className="warnb">{G.wayName(disp.kind, lang)}{disp.to ? ' · ' + disp.to : ''}{disp.dueAt ? ' · ' + t('by ', 'እስከ ') + dayTime(disp.dueAt) : ''}</div> : null}
            <Kv rows={[...goodsRows(g, t, lang), [t('Care', 'ጥንቃቄ'), G.handlingName(g.handling, lang)], ['CIF', g.cif ? money(g.cif) : ''], [t('Duty and tax', 'ቀረጥና ታክስ'), g.dutytax ? money(g.dutytax) : ''], ['FOB', g.fob ? money(g.fob) : ''], [t('Market price', 'የገበያ ዋጋ'), g.market ? money(g.market) : ''], [t('Lot', 'ዕጣ'), g.lotId]]} />
          </div>
          <div className="acts" style={{ justifyContent: 'flex-start', marginBottom: 18 }}>
            {canSell(g) && can('sales') ? <button className="p" onClick={() => go('sell', g.id)}>{g.lotStatus === 'unsold' ? t('Sell again', 'እንደገና ሽጥ') : t('Sell', 'ሽጥ')}</button> : null}
            {disp && can('store') ? <button className="p" onClick={hand}>{disp.kind === 'destroy' ? t('Record destruction', 'ማውደሙን መዝግብ') : t('Hand over', 'አስረክብ')}</button> : null}
            {disp && mgr ? <button className="d" onClick={() => open(<Ask title={t('Cancel this decision?', 'ይህ ውሳኔ ይሰረዝ?')} ok={t('Yes, cancel', 'አዎ፣ ሰርዝ')} danger run={() => post('/api/disposals/' + disp.id + '/cancel')} />)}>{t('Cancel decision', 'ውሳኔውን ሰርዝ')}</button> : null}
            {free && mgr ? <button onClick={() => open(<Dispose g={g} />)}>{t('Transfer, destroy or return', 'አስተላልፍ፣ አውድም ወይም መልስ')}</button> : null}
            {free && can('store', 'sales') ? <button onClick={() => go('edit', g.id)}>{t('Edit or move', 'አስተካክል ወይም ቦታ ቀይር')}</button> : null}
            {g.status !== 'out' && can('store') ? <button onClick={count}>{t('Count', 'ቁጠር')}</button> : null}
            {free && mgr ? <button onClick={hold}>{g.hold ? t('Lift hold', 'እገዳ አንሳ') : t('Legal hold', 'በሕግ አግድ')}</button> : null}
            <button onClick={() => open(<ReceiptDoc g={g} />)}>{t('Print receipt', 'የገቢ ደረሰኝ አትም')}</button>
            {done ? <button onClick={() => open(gate(done.receiver, done.plate, done.doneAt, done.ref))}>{t('Print gate pass', 'የበር መውጫ አትም')}</button> : null}
          </div>
        </div>
        <div className="panel"><h3>{t('Bin card', 'ቢን ካርድ')}</h3><ul className="log">{d.log.slice().reverse().map((x, i) => <li key={i}><b>{(LOG[x.kind] || [x.kind, x.kind])[lang === 'am' ? 1 : 0]}</b>{x.qty != null ? ' · ' + money(x.qty) : ''}{x.ref ? ' · ' + x.ref : ''}{x.note ? <div className="note">{noteText(x.note, lang)}</div> : null}<small>{dayTime(x.ts)} · {x.actor}</small></li>)}</ul></div>
      </div>
    </>
  );
}

function Dispose({ g }) {
  const { t, lang, open } = useB();
  const first = g.grp === 'currency' || g.grp === 'precious' ? 'nbe' : g.grp === 'heritage' ? 'heritage' : '';
  const kinds = ['soe', 'gov', 'charity', 'nbe', 'heritage', 'destroy', 'return'].filter((k) => (!g.hold || k === 'return') && (first ? k === first || k === 'return' || k === 'destroy' : k !== 'nbe'));
  const why = { soe: t('Pays the starting price. Must pay and collect within 10 working days.', 'የመነሻ ዋጋውን ይከፍላል። በ10 የሥራ ቀናት ውስጥ ከፍሎ ይረከባል።'), gov: t('Needs a decision of the Ministry of Finance.', 'የገንዘብ ሚኒስቴር ውሳኔ ያስፈልጋል።'), charity: t('Needs an approval letter.', 'የፈቃድ ደብዳቤ ያስፈልጋል።'), nbe: t('Currency at the day rate, gold and minerals at the bank price.', 'ገንዘብ በዕለቱ ምንዛሪ፣ ወርቅና ማዕድን በባንኩ መግዣ ዋጋ።'), heritage: t('Goods that may be heritage items.', 'እንደ ቅርስ ሊቆጠር የሚችል ዕቃ።'), destroy: t('Harmful, below standard or cannot be used. A regulator or the police should be present.', 'ለጤና ጎጂ፣ ከጥራት በታች ወይም የማያገለግል። ተቆጣጣሪ መ/ቤት ወይም ፖሊስ ሊገኝ ይገባል።'), return: t('A court or authority ordered it, or the importer finished clearance.', 'በፍርድ ቤት ወይም በሚመለከተው አካል ውሳኔ፣ ወይም አስመጪው ሥነ ሥርዓቱን ሲፈጽም።') };
  const next = (k) => open(<Ask title={G.wayName(k, lang)} text={why[k]} ok={t('Decide', 'ወስን')} danger={k === 'destroy'} run={(f) => api.post('/api/goods/' + g.id + '/dispose', { ...f, kind: k })} fields={[
    k === 'destroy' ? null : { k: 'to', label: t('Who receives it', 'ተረካቢ ተቋም ወይም ሰው'), value: k === 'nbe' ? t('National Bank of Ethiopia', 'የኢትዮጵያ ብሔራዊ ባንክ') : k === 'return' ? g.ownerName : '' }, { k: 'ref', label: t('Decision or letter number', 'የውሳኔ ወይም የደብዳቤ ቁጥር') }, k === 'soe' || k === 'nbe' ? { k: 'amount', label: t('Amount to be paid (ETB)', 'የሚከፈል መጠን (ብር)'), cash: true, value: k === 'soe' ? Math.max(g.cif, g.dutytax) || g.market : 0 } : null, k === 'destroy' ? { k: 'witness', label: t('Who will be present', 'የሚገኘው ታዛቢ') } : null, { k: 'note', label: t('Note', 'ማስታወሻ') }].filter(Boolean)} />);
  return <Dialog title={t('What should happen to the goods?', 'ዕቃው ምን ይደረግ?')}>{kinds.map((k) => <button key={k} type="button" className="opt" style={{ marginTop: 8 }} onClick={() => next(k)}><span><b>{G.wayName(k, lang)}</b><small>{why[k]}</small></span></button>)}</Dialog>;
}
