import { day, dayTime } from './dates.js';
import { conditionName, groupName, money, specName, SPEC, specialName, srcName, unitName } from './goods.js';

// The auction notice with everything Art. 6(1)(a)-(g) asks for. One text for the public page, the print-out and the preview.
export function noticeRows(l, org, s, lang) {
  const am = lang === 'am', L = (e, a) => (am ? a : e), n = l.need || {}, sp = l.spec || {};
  const spec = Object.keys(SPEC).filter((k) => sp[k]).map((k) => specName(k, lang) + ': ' + sp[k]).join(' · ');
  const cond = [n.tin || n.license ? L('A renewed trade licence of any kind and a TIN', 'በማንኛውም ዘርፍ የታደሰ የንግድ ፈቃድ እና የግብር ከፋይ መለያ ቁጥር') : '', n.adult ? L('Any Ethiopian aged 18 or over may take part', 'ዕድሜው ከ18 ዓመት በላይ የሆነ ኢትዮጵያዊ መሳተፍ ይችላል') : '', n.doc ? L('Tender document: ' + money(s.docFee) + ' ETB, not refundable', 'የጨረታ ሰነድ፦ ብር ' + money(s.docFee) + ' (የማይመለስ)') : '', l.special && !n.license ? L('No trade licence needed', 'የንግድ ፈቃድ አያስፈልግም') : ''].filter(Boolean).join('. ');
  return [
    [L('Goods', 'የዕቃው ዓይነት'), l.title + (l.code ? ' (' + l.code + ')' : '')], [L('Description', 'መግለጫ'), l.desc], [L('Details', 'ዝርዝር'), spec], [L('Quantity', 'ብዛት'), l.qty ? money(l.qty) + ' ' + unitName(l.unit, lang) : ''], [L('Condition', 'ይዞታ'), l.condition ? conditionName(l.condition, lang) : ''], [L('Source', 'ምንጭ'), l.src ? srcName(l.src, lang) : ''],
    [L('Way of sale', 'የሽያጭ ዘዴ'), l.special ? L('Special sale: ', 'ልዩ ሽያጭ፦ ') + specialName(l.specialReason, lang) : l.mode === 'live' ? L('Open-cry auction (live)', 'ሐራጅ ጨረታ') : L('Sealed tender', 'ግልጽ ጨረታ (በታሸገ ኤንቨሎፕ)')],
    [L('Starting price', 'የጨረታ መነሻ ዋጋ'), l.noReserve ? L('No starting price has been set for these goods', 'ለዚህ ዕቃ የመነሻ ዋጋ አልተወሰነም') : money(l.initial) + ' ' + L('ETB, VAT not included', 'ብር (ተ.እ.ታ. አይጨምርም)')],
    [L('Bid security', 'የጨረታ ማስከበሪያ'), l.security ? money(l.security) + ' ' + L('ETB (' + l.secPct + '%) by certified cheque or CPO', 'ብር (' + l.secPct + '%) በተረጋገጠ ቼክ ወይም በሲፒኦ') : L('None', 'አያስፈልግም')],
    [l.mode === 'live' ? L('Auction ends', 'ሐራጁ የሚጠናቀቅበት') : L('Tender opens', 'ጨረታው የሚከፈትበት'), dayTime(l.end, lang, true)], [L('Place', 'ቦታ'), (l.openPlace || org.address || org.name || '') + L(', and online on Chereta', ' እና በቸረታ ድረ ገጽ')], [L('See the goods', 'ዕቃውን ማየት'), l.view || org.view], [L('Who can take part', 'ቅድመ ሁኔታዎች'), cond], [L('Published', 'የወጣበት ቀን'), l.created ? day(l.created, lang) + (l.media ? ' · ' + l.media : '') : ''],
  ].filter((r) => r[1]);
}
export const rightToCancel = (lang) => (lang === 'am' ? 'መሥሪያ ቤቱ ዕቃዎቹን ለመሸጥ የተሻለ አማራጭ ካገኘ ጨረታውን በሙሉ ወይም በከፊል የመሰረዝ መብቱ የተጠበቀ ነው።' : 'The office may cancel this sale fully or partly if it finds a better way to sell the goods.');
export const whoMayNot = (lang) => (lang === 'am' ? 'የዕቃው ባለቤት፣ የጥቅም ግጭት ያለባቸው፣ በጨረታው ሥራ ላይ የሚሳተፉ የኮሚሽኑ ሠራተኞች እና የታገዱ ተጫራቾች መሳተፍ አይችሉም።' : 'The owner of the goods, anyone with a conflict of interest, Commission staff who work on the sale, and suspended bidders may not take part.');
