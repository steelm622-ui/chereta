import React, { useEffect } from 'react';
import { noticeRows, rightToCancel, whoMayNot } from '../shared/Notice.jsx';
import { useB, Dialog, Kv, money, G } from './ui.jsx';

// Printable papers. The numbers in brackets are the form numbers of the 2014 E.C. warehouse manual.
function Paper({ title, form, children, sign, stamp }) {
  const { t, w, close } = useB();
  const print = () => { document.body.classList.add('printing'); window.print(); document.body.classList.remove('printing'); };
  useEffect(() => () => document.body.classList.remove('printing'), []);
  return (
    <Dialog wide>
      <div className="mbtns noprint" style={{ margin: '0 0 14px' }}><button className="btn ghost" onClick={close}>{t('Close', 'ዝጋ')}</button><button className="btn" onClick={print}>{t('Print or save as PDF', 'አትም ወይም በPDF አስቀምጥ')}</button></div>
      <div className="paper">
        <div className="hd"><b>{t('Ethiopian Customs Commission', 'የኢትዮጵያ ጉምሩክ ኮሚሽን')}</b>{w.org.name}{w.org.phone ? ' · ' + w.org.phone : ''}{form ? <div style={{ float: 'right', fontSize: 12 }}>{t('Form ', 'ቅጽ ') + form}</div> : null}</div>
        <h2>{title}</h2>{children}
        {sign ? <div className="sig">{sign.map((s) => <div key={s}><b>{s}</b><p>{t('Name', 'ስም')}:</p><p>{t('Signature', 'ፊርማ')}:</p><p>{t('Date', 'ቀን')}:</p></div>)}</div> : null}
        {stamp ? <div className="stampbox">{t('Official stamp', 'ማኅተም')}</div> : null}
      </div>
    </Dialog>
  );
}
export function NoticeDoc({ l, tender }) {
  const { t, w, lang } = useB();
  return (
    <Paper title={tender ? t('Tender document', 'የጨረታ ሰነድ') + ' ' + l.id : t('Auction notice', 'የጨረታ ማስታወቂያ') + ' ' + l.id} stamp>
      <Kv rows={noticeRows(l, w.org, w.settings, lang)} />
      <p>{rightToCancel(lang)}</p><p>{whoMayNot(lang)}</p>
      {tender ? <>
        <p><b>{t('Payment:', 'ክፍያ፦')}</b> {[w.org.bank, w.org.account, w.org.holder].filter(Boolean).join(', ') || '-'}. <b>{t('CPO payable to:', 'ሲፒኦ የሚሠራለት፦')}</b> {w.org.cpo || '-'}</p>
        <p>{t(`The winner pays and collects the goods within ${w.settings.paymentDays} working days of the winner notice. If not, the bid security goes to the state.`, `አሸናፊው ማሸነፉ ከተገለጸለት ጊዜ ጀምሮ በ${w.settings.paymentDays} የሥራ ቀናት ውስጥ ክፍያ ፈጽሞ ዕቃውን ይረከባል። ይህን ካላደረገ የጨረታ ማስከበሪያው ለመንግሥት ገቢ ይሆናል።`)}</p>
        {l.mode === 'sealed' ? <div className="sig"><div><b>{t('Bidder', 'ተጫራች')}</b><p>{t('Name', 'ስም')}:</p><p>{t('TIN', 'የግብር ከፋይ ቁጥር')}:</p><p>{t('Phone', 'ስልክ')}:</p></div><div><b>{t('My price (ETB)', 'ያቀረብኩት ዋጋ (ብር)')}</b><p>{t('In figures', 'በአሃዝ')}:</p><p>{t('In words', 'በፊደል')}:</p><p>{t('Signature', 'ፊርማ')}:</p></div></div> : null}
      </> : null}
    </Paper>
  );
}
export function WinnerDoc({ l }) {
  const { t, day } = useB();
  return (
    <Paper form="04" title={t('Notice of the winner', 'የጨረታ አሸናፊነት ማስታወቂያ')} stamp sign={[t('Approved by the branch manager', 'ያጸደቀው የቅርንጫፍ ሥራ አስኪያጅ')]}>
      <p>{t('Date: ', 'ቀን፦ ') + day(l.approvedAt)}</p>
      <table><thead><tr>{[t('Winner', 'የአሸናፊው ሙሉ ስም'), t('Goods', 'የዕቃው ዓይነት'), t('Item code', 'የዕቃው መለያ ኮድ'), t('Starting price', 'የጨረታ መነሻ'), t('CPO', 'የሲፒኦ መጠን (ብር)'), t('Winning price', 'ያሸነፉበት ጠቅላላ ዋጋ')].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody><tr><td>{l.winner}</td><td>{l.title}</td><td>{l.code || l.id}</td><td>{l.noReserve ? '-' : money(l.initial)}</td><td>{money(l.security)}</td><td>{money(l.finalPrice)}</td></tr></tbody></table>
      {l.results && l.results.length ? <><p><b>{t('All offers', 'የቀረቡ ዋጋዎች በሙሉ')}</b></p><table><tbody>{l.results.map((r, i) => <tr key={i}><td>{i + 1}</td><td>{r.name}</td><td>{money(r.amt)}</td></tr>)}</tbody></table></> : null}
      <p>{t('Bidders who have a complaint can submit it until ', 'በጨረታው ሂደት ላይ ቅሬታ ያላችሁ ተጫራቾች እስከ ') + day(l.complainUntil) + t(' at this branch or on Chereta.', ' ድረስ በቅርንጫፍ ጽ/ቤቱ ወይም በቸረታ ድረ ገጽ ማቅረብ ትችላላችሁ።')}</p>
    </Paper>
  );
}
export function goodsRows(g, t, lang) {
  return [[t('Item code', 'መለያ ኮድ'), g.no], [t('Goods', 'ዕቃ'), g.title], [t('Kind', 'ዓይነት'), G.groupName(g.grp, lang)], [t('Quantity', 'ብዛት'), money(g.qty) + ' ' + G.unitName(g.unit, lang)], [t('Condition', 'ይዞታ'), G.conditionName(g.condition, lang)], ...Object.keys(g.spec || {}).map((k) => [G.specName(k, lang), g.spec[k]]), [t('Source', 'ምንጭ'), G.srcName(g.src, lang)], [t('Decision or declaration no.', 'የውሳኔ/ዲክላራሲዮን ቁጥር'), g.ref], [t('Owner or importer', 'ባለቤት/አስመጪ'), g.ownerName], [t('Place', 'ቦታ'), [g.warehouse, g.shelf].filter(Boolean).join(' · ')]];
}
export function ReceiptDoc({ g }) {
  const { t, lang, day } = useB();
  return <Paper form={g.grp === 'vehicle' ? '01' : ''} title={t('Goods received', 'የገቢ ዕቃ ማረጋገጫ')} sign={[t('Delivered by', 'አስረካቢ'), t('Received by', 'ተረካቢ')]}><Kv rows={[[t('Date', 'ቀን'), day(g.createdAt)], ...goodsRows(g, t, lang), [t('Brought by', 'ያቀረበው'), g.receivedFrom], [t('Registered by', 'የመዘገበው'), g.createdBy]]} />
    {g.grp === 'vehicle' ? <><p><b>{t('Check with the vehicle', 'ከተሽከርካሪው ጋር የሚረጋገጡ')}</b></p><table><tbody>{[[t('Spare wheel', 'ተቀያሪ ጎማ'), t('Jack', 'ክሪክ')], [t('Mirrors', 'መስታወቶች'), t('Lights', 'መብራቶች')], [t('Radio', 'ሬዲዮ'), t('Battery', 'ባትሪ')], [t('Keys', 'ቁልፎች'), t('Odometer (km)', 'የኪ.ሜ. ንባብ')], [t('Fuel type and level', 'የነዳጅ ዓይነትና መጠን'), t('Dents or missing parts', 'ግጭት ወይም ጉድለት')]].map((r) => <tr key={r[0]}><td>{r[0]}</td><td style={{ width: 90 }} /><td>{r[1]}</td><td style={{ width: 90 }} /></tr>)}</tbody></table></> : null}</Paper>;
}
export function GateDoc({ no, person, plate, items, place, ref, by, date }) {
  const { t, day } = useB();
  return <Paper form="03" title={t('Gate pass for goods leaving the warehouse', 'ከውርስ መጋዘን ለሚወጣ ዕቃ የሚሰጥ የበር መውጫ')} stamp sign={[t('Goods administration coordinator', 'የተተዉና የተወረሱ ንብረቶች አስተዳደር ቡድን አስተባባሪ'), t('Received by', 'ተረካቢ')]}><Kv rows={[[t('Number', 'ቁጥር'), no], [t('Date', 'ቀን'), day(date)], [t('Person taking the goods', 'ዕቃውን ወጪ የሚያደርገው ግለሰብ ስም'), person], [t('Vehicle plate', 'የተሽከርካሪ ሰሌዳ ቁጥር'), plate], ...items, [t('Warehouse', 'ዕቃው የሚወጣበት መጋዘን'), place], [t('Release letter or lot number', 'የተፈቀደበት ደብዳቤ ቁጥር'), ref], [t('Approved by', 'የፈቀደው የሥራ ኃላፊ'), by]]} /></Paper>;
}
