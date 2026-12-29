import React, { useMemo, useState } from 'react';
import { shrinkImage } from '../shared/image.js';
import { noticeRows, rightToCancel } from '../shared/Notice.jsx';
import { useB, api, G, money, Fd, Txt, Cash, Sel, Opt, Kv, errText } from './ui.jsx';
import { GoodsFields, blank, checkGoods, fromGoods, toBody } from './goods.jsx';

// The same rule as server/rules.js startingPrice(); the server always calculates the final figure itself.
function preview(basis, round, v) {
  if (basis === 'nodata' || (basis === 'import' && round >= 3) || ((basis === 'lowdemand' || basis === 'market') && round >= 2)) return { none: true, live: true, price: 0 };
  if (basis === 'import') return round === 1 ? { price: v.cif && v.dutytax ? Math.max(v.cif, v.dutytax) : 0 } : { price: v.cif && v.dutytax && v.fob ? Math.min(v.cif, v.dutytax, v.fob) : 0 };
  if (basis === 'lowdemand') return { price: Math.ceil(v.cif * 0.7), live: true };
  return { price: v.market };
}
const tidyStep = (p) => { const r = p * 0.02, u = r >= 20000 ? 5000 : r >= 2000 ? 1000 : r >= 400 ? 500 : 100; return Math.max(u, Math.round(r / u) * u); };

export default function Sell({ id }) {
  const { t, lang, w, go, toast, reload, can, day } = useB(), g0 = w.goods.find((g) => g.id === Number(id)), prev = g0 && g0.lotId ? w.lots.find((l) => l.id === g0.lotId) : null, org = w.org, s = w.settings, customs = org.kind !== 'organization', mgr = can();
  const [step, setStep] = useState(g0 ? 1 : 0), [f, setF] = useState(() => (g0 ? fromGoods(g0) : { ...blank })), [errs, setErrs] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [photos, setPhotos] = useState([]);
  const round = prev ? prev.round + (prev.resale === 'failed' && !prev.special ? 1 : 0) : 1, repeat = !!prev;
  const [x, setX] = useState({ basis: prev ? prev.basis : customs ? 'import' : 'market', mode: prev ? prev.mode : 'sealed', step: 0, special: false, reason: '', openDay: '', hour: '10', view: org.view || (prev ? prev.view : ''), place: org.address || (prev ? prev.openPlace : ''), media: '' });
  const set = (p) => { setF((o) => ({ ...o, ...p })); setErrs({}); setErr(''); }, sx = (p) => { setX((o) => ({ ...o, ...p })); setErrs({}); setErr(''); };
  const pr = preview(x.basis, round, f), live = pr.live || x.mode === 'live', raise = x.step || tidyStep(pr.price);
  const first = repeat ? w.calendar.again : w.calendar.first, enforce = s.enforceNotice && !x.special, minDays = repeat ? s.noticeRepeat : s.noticeFirst;
  const days = useMemo(() => (x.special ? [w.now, ...w.calendar.days].filter((d, i) => i < 15) : w.calendar.days.filter((d) => !enforce || d >= first)), [w, x.special, enforce, first]);
  const dk = (ms) => Math.floor((ms + 3 * 3600000) / 86400000), ymd = (ms) => new Date(ms + 3 * 3600000).toISOString().slice(0, 10);
  const dateStr = x.date || ymd(days[0] || first), timeStr = x.time || '10:00', openAt = Date.parse(dateStr + 'T' + timeStr + ':00+03:00') || 0;
  const names = [t('Goods', 'ዕቃው'), t('Price', 'ዋጋ'), t('Sale', 'ሽያጭ'), t('Check', 'ማረጋገጫ')];
  const next = () => {
    const e = {};
    if (step === 0) { Object.assign(e, checkGoods(f, t)); }
    if (step <= 1 && customs && f.src === 'seized' && !f.ref.trim()) e.ref = t('Enter the final confiscation decision number.', 'የመጨረሻ የውርስ ውሳኔ ቁጥር ያስገቡ።');
    if (step === 1 && !pr.none && !(pr.price > 0)) e.price = t('Fill in the amounts to get the starting price.', 'የመነሻ ዋጋው እንዲሰላ መጠኖቹን ይሙሉ።');
    if (step === 2) { if (customs && !x.view.trim()) e.view = t('Say when and where bidders can see the goods.', 'ዕቃው የሚታይበትን ቀን፣ ሰዓትና ቦታ ያስገቡ።'); if (x.special && !x.reason) e.reason = t('Choose a reason.', 'ምክንያት ይምረጡ።'); if (x.special && pr.price > s.specialMax) e.reason = t('The price is above the special sale limit of ', 'ዋጋው ከልዩ ሽያጭ ጣሪያ ይበልጣል፦ ') + money(s.specialMax); }
    if (step === 2) {
      if (!x.date && !days.length && !first) e.open = t('Choose the date.', 'ቀኑን ይምረጡ።');
      else if (!openAt) e.open = t('Choose the date and time.', 'ቀኑንና ሰዓቱን ይምረጡ።');
      else if (openAt < w.now + 3600000) e.open = t('Choose a time at least one hour from now.', 'ከአሁን ቢያንስ ከአንድ ሰዓት በኋላ ያለ ሰዓት ይምረጡ።');
      else if (openAt > w.now + 90 * 86400000) e.open = t('The date can be at most 90 days from today.', 'ቀኑ ከዛሬ ቢበዛ 90 ቀን ሊሆን ይችላል።');
      else if (enforce && dk(openAt) < dk(first)) e.open = t(`With the ${minDays}-day notice rule, the earliest date is ${day(first, true)}.`, `በ${minDays} ቀን የማስታወቂያ ደንብ መሠረት ቀደም ብሎ የሚሆነው ቀን ${day(first, true)} ነው።`);
      else if (enforce && days.length && dk(openAt) <= dk(days[days.length - 1]) && !days.some((d) => dk(d) === dk(openAt))) e.open = t('This must be a working day. Weekends and holidays are not allowed.', 'የሥራ ቀን መሆን አለበት። ቅዳሜ፣ እሑድና በዓላት አይፈቀዱም።');
    }
    if (Object.keys(e).length) { setErrs(e); setErr(t('Something is missing. Check the red text.', 'ያልተሞላ አለ። በቀይ የተጻፈውን ይመልከቱ።')); return; }
    setErr(''); setStep(step + 1); window.scrollTo(0, 0);
  };
  const publish = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api.post('/api/lots', { ...toBody(f), goodsId: g0 ? g0.id : undefined, basis: x.basis, mode: live ? 'live' : 'sealed', step: live ? raise || 1000 : 0, special: x.special, specialReason: x.reason, openAt, view: x.view, openPlace: x.place, media: x.media, photos });
      await reload(); toast(t('Published: ', 'ወጥቷል፦ ') + r.id); go('sales', r.id);
    } catch (e) { setErr(errText(e, lang)); setBusy(false); }
  };
  const addPhotos = async (e) => { const fs = Array.from(e.target.files || []).slice(0, 3 - photos.length), out = []; e.target.value = ''; for (const p of fs) try { out.push(await shrinkImage(p, 900, 'image/jpeg', 0.7)); } catch (_) { toast(t('A photo could not be used.', 'አንድ ፎቶ መጠቀም አልተቻለም።'), true); } setPhotos((q) => [...q, ...out].slice(0, 3)); };
  const lot = { ...f, qty: Number(f.qty), title: f.title, code: g0 ? g0.no : '', mode: live ? 'live' : 'sealed', noReserve: pr.none, initial: pr.price, security: x.special || pr.none ? 0 : Math.ceil(pr.price * s.depositPercent / 100), secPct: s.depositPercent, end: openAt, openPlace: x.place, view: x.view, special: x.special, specialReason: x.reason, created: w.now, media: x.media,
    need: { doc: !x.special, adult: f.grp === 'vehicle', tin: f.grp !== 'vehicle' && !(x.special && pr.price <= s.noLicenceMax) } };
  const basisText = { import: t('Imported goods', 'ከውጭ የገባ ዕቃ'), lowdemand: t('Imported goods with low demand', 'ተፈላጊነቱ ዝቅተኛ የሆነ ዕቃ'), market: t('Caught while leaving the country', 'ከአገር ሊወጣ ሲል የተያዘ ዕቃ'), nodata: t('No price information exists', 'የዋጋ መረጃ ያልተገኘለት') };
  return (
    <div className="panel form">
      <ol className="steps">{names.map((n, i) => <li key={n} className={i === step ? 'on' : i < step ? 'ok' : ''}>{i + 1}. <span>{n}</span></li>)}</ol>
      {g0 && step < 3 ? <div className="warnb ok"><b>{f.title}</b> · {g0.no}{repeat ? ' · ' + t('sale number ', 'የሽያጭ ዙር ') + round : ''}</div> : null}
      {step === 0 ? <GoodsFields f={f} set={set} errs={errs} forSale /> : null}
      {step === 1 ? (
        <>
          <p style={{ marginTop: 0 }}>{t('Which goods are these? The starting price is then calculated the way the directive says.', 'ዕቃው የትኛው ነው? የመነሻ ዋጋው በመመሪያው መሠረት ይሰላል።')}</p>
          {customs ? <>
            <Opt on={x.basis === 'import'} onClick={() => sx({ basis: 'import' })} title={basisText.import} text={t('First sale: the higher of CIF and duty+tax. Second: the lowest of CIF, duty+tax and FOB. Third: auction without a starting price.', 'መጀመሪያ፦ ከCIF እና ከቀረጥና ታክስ ድምር ከፍተኛው። ሁለተኛ፦ ከCIF፣ ከቀረጥና ታክስ እና ከFOB ዝቅተኛው። ሦስተኛ፦ ያለ መነሻ ዋጋ በሐራጅ።')} />
            <Opt on={x.basis === 'lowdemand'} onClick={() => sx({ basis: 'lowdemand' })} title={basisText.lowdemand} text={t('Live auction starting at CIF less 30%.', 'ከCIF 30% ተቀንሶ በሐራጅ።')} />
            <Opt on={x.basis === 'market'} disabled={!mgr} onClick={() => sx({ basis: 'market' })} title={basisText.market} text={mgr ? t('Current average local market price, approved by the manager.', 'በሥራ አስኪያጁ የጸደቀ ወቅታዊ አማካይ የአካባቢ ገበያ ዋጋ።') : t('Only the branch manager can use a market price.', 'የገበያ ዋጋን መጠቀም የሚችለው ሥራ አስኪያጁ ብቻ ነው።')} />
            <Opt on={x.basis === 'nodata'} onClick={() => sx({ basis: 'nodata' })} title={basisText.nodata} text={t('The valuation team has certified it. Live auction without a starting price.', 'የዋጋ አወሳሰን ቡድኑ ማረጋገጫ ሰጥቷል። ያለ መነሻ ዋጋ በሐራጅ።')} />
          </> : null}
          {pr.none ? null : <div className="g2">
            {x.basis === 'import' || x.basis === 'lowdemand' ? <Cash id="cif" label={t('CIF value (ETB)', 'የCIF ዋጋ (ብር)')} v={f.cif} set={(v) => set({ cif: v })} /> : null}
            {x.basis === 'import' ? <Cash id="dt" label={t('Duty and tax total (ETB)', 'የቀረጥና ታክስ ድምር (ብር)')} v={f.dutytax} set={(v) => set({ dutytax: v })} /> : null}
            {x.basis === 'import' && round > 1 ? <Cash id="fob" label={t('FOB value (ETB)', 'የFOB ዋጋ (ብር)')} v={f.fob} set={(v) => set({ fob: v })} /> : null}
            {x.basis === 'market' ? <Cash id="mk" label={t('Market price (ETB)', 'የገበያ ዋጋ (ብር)')} v={f.market} set={(v) => set({ market: v })} /> : null}
          </div>}
          {(g0 && customs && f.src === 'seized') || x.basis === 'nodata' ? <Txt id="dref" max={60} label={x.basis === 'nodata' ? t('Valuation team certificate or decision no.', 'የዋጋ አወሳሰን ቡድን ማረጋገጫ ወይም የውሳኔ ቁጥር') : t('Final confiscation decision no.', 'የመጨረሻ የውርስ ውሳኔ ቁጥር')} err={errs.ref} v={f.ref} set={(v) => set({ ref: v })} /> : null}
          <div className="calc"><small>{t('Starting price', 'የጨረታ መነሻ ዋጋ')}</small><b>{pr.none ? t('No starting price', 'ያለ መነሻ ዋጋ') : money(pr.price) + ' ' + t('ETB', 'ብር')}</b><small>{pr.none ? t('Bids start from zero in a live auction. No bid security.', 'በሐራጅ ከዜሮ ይጀምራል። ማስከበሪያ አይጠየቅም።') : t('VAT not included. Bid security ' + s.depositPercent + '%: ' + money(Math.ceil(pr.price * s.depositPercent / 100)) + ' ETB', 'ተ.እ.ታ. አይጨምርም። ማስከበሪያ ' + s.depositPercent + '%፦ ብር ' + money(Math.ceil(pr.price * s.depositPercent / 100)))}</small></div>
          {errs.price ? <div className="fe">{errs.price}</div> : null}
        </>
      ) : null}
      {step === 2 ? (
        <>
          <label>{t('How do people bid?', 'ጨረታው እንዴት ይካሄድ?')}</label>
          {pr.live ? <div className="warnb">{t('The directive asks for a live auction in this case.', 'በዚህ ሁኔታ መመሪያው የሚፈቅደው ሐራጅ ጨረታ ነው።')}</div> : <Opt on={!live} onClick={() => sx({ mode: 'sealed' })} title={t('Sealed tender', 'ግልጽ ጨረታ (በታሸገ ዋጋ)')} text={t('Offers stay secret until the opening time. The usual choice.', 'ዋጋዎች እስከ መክፈቻው ሰዓት ሚስጥር ናቸው። የተለመደው ምርጫ።')} />}
          <Opt on={live} onClick={() => sx({ mode: 'live' })} title={t('Live auction', 'ሐራጅ ጨረታ')} text={t('Everyone sees the price rise. At least two bidders are needed.', 'ሁሉም ዋጋው ሲጨምር ያያል። ቢያንስ ሁለት ተጫራቾች ያስፈልጋሉ።')} />
          {live ? <Cash id="stp" label={t('Smallest raise (ETB)', 'ዝቅተኛ ጭማሪ (ብር)')} hint={t('Suggested: ', 'የሚመከር፦ ') + money(tidyStep(pr.price) || 1000)} v={x.step} set={(v) => sx({ step: v })} /> : null}
          <div className="g2">
            <Fd id="opd" label={live ? t('Auction ends on', 'ሐራጁ የሚጠናቀቅበት ቀን') : t('Tender opens on', 'ጨረታው የሚከፈትበት ቀን')} err={errs.open} hint={x.special ? t('A special sale needs no minimum notice.', 'ልዩ ሽያጭ ዝቅተኛ የማስታወቂያ ጊዜ አያስፈልገውም።') : enforce ? t(`The notice must be out for ${minDays} working days first. Weekends and holidays are skipped.`, `ማስታወቂያው መጀመሪያ ለ${minDays} የሥራ ቀናት ይቆያል። ቅዳሜ፣ እሑድና በዓላት አይቆጠሩም።`) : ''}><input className={'inp' + (errs.open ? ' bad' : '')} id="opd" type="date" value={dateStr} min={ymd(w.now)} onChange={(e) => sx({ date: e.target.value })} /></Fd>
            <Fd id="oph" label={t('Time', 'ሰዓት')}><input className="inp" id="oph" type="time" value={timeStr} onChange={(e) => sx({ time: e.target.value })} /></Fd>
          </div>
          <Txt id="vw" max={200} label={t('When and where can people see the goods?', 'ዕቃው የሚታይበት ቀን፣ ሰዓትና ቦታ')} err={errs.view} ph={t('e.g. Mon to Fri 8:30 to 11:30, Kality warehouse 2', 'ለምሳሌ፦ ከሰኞ እስከ ዓርብ ከ2:30 እስከ 5:30፣ ቃሊቲ መጋዘን 2')} v={x.view} set={(v) => sx({ view: v })} />
          <Txt id="pl" max={160} label={t('Place of the opening', 'ጨረታው የሚከፈትበት ቦታ')} v={x.place} set={(v) => sx({ place: v })} />
          <Txt id="med" max={160} label={t('Newspaper or other media, if used', 'ማስታወቂያው የወጣበት ጋዜጣ ወይም ሚዲያ (ካለ)')} ph={t('e.g. Addis Zemen, 24 Dec', 'ለምሳሌ፦ አዲስ ዘመን')} v={x.media} set={(v) => sx({ media: v })} />
          <label>{t('Photos (up to 3)', 'ፎቶዎች (እስከ 3)')}</label>
          <div className="phs">{photos.map((d, i) => <span className="ph" key={i}><img alt="" src={d} /><button type="button" aria-label={t('Remove', 'አስወግድ')} onClick={() => setPhotos(photos.filter((_, k) => k !== i))}>×</button></span>)}{photos.length < 3 ? <label className="addph" style={{ margin: 0 }}>+ {t('Photo', 'ፎቶ')}<input type="file" accept="image/*" multiple hidden onChange={addPhotos} /></label> : null}</div>
          {mgr && !pr.none ? <details className="more-opts" open={x.special}><summary>{t('Special sale', 'ልዩ ሽያጭ')}</summary><label className="chk"><input type="checkbox" checked={x.special} onChange={(e) => sx({ special: e.target.checked })} /><span>{t(`Sell quickly without bid security (up to ${money(s.specialMax)} ETB)`, `ያለ ማስከበሪያ በፍጥነት ይሸጥ (እስከ ብር ${money(s.specialMax)})`)}</span></label>{x.special ? <Sel id="spr" label={t('Reason', 'ምክንያት')} err={errs.reason} v={x.reason} set={(v) => sx({ reason: v })} options={[['', t('Choose', 'ይምረጡ')], ...Object.keys(G.SPECIAL).map((k) => [k, G.specialName(k, lang)])]} /> : null}</details> : null}
        </>
      ) : null}
      {step === 3 ? <><p style={{ marginTop: 0 }}>{t('This is the notice everyone will see. Is it correct?', 'ሁሉም የሚያየው ማስታወቂያ ይህ ነው። ትክክል ነው?')}</p><Kv rows={noticeRows(lot, org, s, lang)} /><p className="note">{rightToCancel(lang)}</p>{!org.account ? <div className="warnb bad">{t('Your bank details are missing, so bidders do not know where to pay. Add them under "Office details".', 'የባንክ መረጃ አልተሞላም፤ ተጫራቾች የት እንደሚከፍሉ አያውቁም። "የቢሮ መረጃ" ውስጥ ይሙሉ።')}</div> : null}</> : null}
      <div className="fe" role="alert">{err}</div>
      <div className="wbtn"><button type="button" className="btn ghost" onClick={() => (step > (g0 ? 1 : 0) ? setStep(step - 1) : go('today'))}>{t('Back', 'ተመለስ')}</button>{step < 3 ? <button type="button" className="btn" onClick={next}>{t('Continue', 'ቀጥል')}</button> : <button type="button" className="btn" disabled={busy} onClick={publish}>{busy ? t('Publishing...', 'በመውጣት ላይ...') : t('Publish the notice', 'ማስታወቂያውን አውጣ')}</button>}</div>
    </div>
  );
}
