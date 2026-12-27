import { useApp } from '../store.jsx';
import { Icon } from '../ui.jsx';
import { PanelShell } from '../shared.jsx';

const faq = (s) => ({
  en: [['Who can bid?', 'Any Ethiopian aged 18 or over can bid on vehicles. For other goods you need a TIN and a renewed trade licence of any kind. Small special sales (up to ' + s.noLicenceMax.toLocaleString() + ' ETB) need neither.'], ['How do I place a bid?', 'Open a lot and follow the numbered steps. You pay ' + s.docFee + ' ETB for the tender document, get a CPO or certified cheque for the bid security (' + s.depositPercent + '% of the starting price), enter both numbers and wait for the branch to approve you.'], ['What is a sealed tender?', 'You enter one price. Nobody can see it, the branch and the Commission included, until the opening time. You can change it until then. After the opening every offer is shown to the bidders who took part.'], ['What happens if I win?', 'The branch manager approves the result. You then have ' + s.paymentDays + ' working days to pay the rest and collect the goods. Enter your bank receipt number on the lot page.'], ['What if I do not pay?', 'You lose the bid security. If this happens twice at one branch in one budget year, you cannot bid at any branch for one year.'], ['And if I lose?', 'Your CPO is returned once the result is announced.'], ['Can I see the goods first?', 'Yes. Viewing days, hours and place are on every lot.']],
  am: [['ማን መጫረት ይችላል?', 'ተሽከርካሪ ላይ ዕድሜው ከ18 ዓመት በላይ የሆነ ማንኛውም ኢትዮጵያዊ መጫረት ይችላል። ለሌሎች ዕቃዎች የግብር ከፋይ መለያ ቁጥር እና በማንኛውም ዘርፍ የታደሰ የንግድ ፈቃድ ያስፈልጋል። እስከ ብር ' + s.noLicenceMax.toLocaleString() + ' ለሆነ ልዩ ሽያጭ ሁለቱም አያስፈልጉም።'], ['እንዴት እጫረታለሁ?', 'ዕጣውን ይክፈቱና በቁጥር የተዘረዘሩትን ደረጃዎች ይከተሉ። ለጨረታ ሰነድ ብር ' + s.docFee + ' ይከፍላሉ፣ ለማስከበሪያ የመነሻ ዋጋውን ' + s.depositPercent + '% በሲፒኦ ወይም በተረጋገጠ ቼክ ያሠራሉ፣ ቁጥሮቹን ያስገባሉ፤ ከዚያ ቅርንጫፉ እስኪያጸድቅ ይጠብቃሉ።'], ['ግልጽ ጨረታ (በታሸገ ዋጋ) ምንድን ነው?', 'አንድ ዋጋ ያስገባሉ። እስከ መክፈቻው ሰዓት ቅርንጫፉንና ኮሚሽኑን ጨምሮ ማንም አያየውም። እስከዚያ መቀየር ይችላሉ። ከተከፈተ በኋላ ሁሉም ዋጋዎች ለተሳተፉት ተጫራቾች ይፋ ይሆናሉ።'], ['ካሸነፍኩ ምን አደርጋለሁ?', 'ሥራ አስኪያጁ ውጤቱን ያጸድቃል። ከዚያ በ' + s.paymentDays + ' የሥራ ቀናት ውስጥ ቀሪውን ከፍለው ዕቃውን ይረከባሉ። የባንክ ደረሰኝ ቁጥሩን በዕጣው ገጽ ላይ ያስገቡ።'], ['ካልከፈልኩስ?', 'ማስከበሪያው ለመንግሥት ገቢ ይሆናል። በአንድ ቅርንጫፍ በአንድ በጀት ዓመት ሁለት ጊዜ ከተከሰተ ለአንድ ዓመት በሁሉም ቅርንጫፎች መጫረት አይችሉም።'], ['ካላሸነፍኩስ?', 'ውጤቱ ከተገለጸ በኋላ ሲፒኦዎ ይመለሳል።'], ['ዕቃውን አስቀድሜ ማየት እችላለሁ?', 'አዎ። የዕይታ ቀን፣ ሰዓትና ቦታ በእያንዳንዱ ዕጣ ላይ ተጽፏል።']],
});

function Rows({ rows }) { return <div className="prose"><ul className="rows">{rows.map((x) => <li key={x[0]}><span>{x[0]}</span><b>{x[1]}</b></li>)}</ul></div>; }
function Bullets({ items, icon }) { return <div className="prose"><ul>{items.map((x) => <li key={x}><Icon name={icon} />{x}</li>)}</ul></div>; }

function Body({ k }) {
  const { lang, settings: s, client } = useApp(); const am = lang === 'am';
  if (k === 'about') return am
    ? <div className="prose"><p>ጨረታ የ{client.am} ቅርንጫፎች የተወረሱ እና የተተዉ ዕቃዎችን በድር ጣቢያ የሚሸጡበት መድረክ ነው። የተመዘገቡ ተጫራቾች በቀጥታ ወይም በታሸገ ጨረታ ይወዳደራሉ።</p><ul><li><Icon name="i-shield" />የተመዘገቡ ተጫራቾች ብቻ</li><li><Icon name="i-clock" />ግልጽ የሰዓት ቆጠራ እና የጨረታ ታሪክ</li><li><Icon name="i-check" />አሸናፊው ክፍያውን ለቅርንጫፉ ይከፍላል</li><li><Icon name="i-doc" />እያንዳንዱ ዕጣ የጉዳይ ማጣሪያ ቁጥር እና የቀረጥ ሁኔታ ይዟል</li></ul></div>
    : <div className="prose"><p>Chereta lets branches of the {client.en} sell confiscated and abandoned goods online. Registered bidders compete live or with sealed bids.</p><ul><li><Icon name="i-shield" />Registered bidders only</li><li><Icon name="i-clock" />Clear countdowns and bid history</li><li><Icon name="i-check" />Winners pay the branch that listed the lot</li><li><Icon name="i-doc" />Every lot shows its case reference and duty status</li></ul></div>;
  if (k === 'faq') return <div className="prose">{faq(s)[am ? 'am' : 'en'].map((x, i) => <details key={x[0]} open={i === 0}><summary>{x[0]}</summary><p>{x[1]}</p></details>)}</div>;
  if (k === 'pricing') {
    const r = am ? [['ምዝገባ', 'ነጻ'], ['የጨረታ ሰነድ', s.docFee + ' ብር ለአንድ ዕጣ፣ አይመለስም'], ['የጨረታ ማስከበሪያ', s.depositPercent + '% ከመነሻ ዋጋ፣ ካላሸነፉ ተመላሽ']] : [['Registration', 'Free'], ['Tender document', s.docFee + ' ETB per lot, not refundable'], ['Bid security', s.depositPercent + '% of the starting price, returned if you do not win']].concat(s.buyerFeePercent ? [['Buyer fee', s.buyerFeePercent + '% of the winning bid']] : []);
    return <Rows rows={r} />;
  }
  if (k === 'terms') return <Bullets icon="i-check" items={am
    ? ['ጨረታ የሚያስገድድ ቃል ነው።', `አሸናፊዎች በቅርንጫፍ ሥራ አስኪያጅ ከጸደቁ በኋላ በ${s.paymentDays} የሥራ ቀናት ውስጥ ይከፍላሉ (በበቂ ምክንያት ሥራ አስኪያጁ አንድ ጊዜ ${s.extendDays} የሥራ ቀናት ሊጨምር ይችላል)።`, `የተከፈለበት ዕቃ በጊዜው ካልተወሰደ የመጋዘን ኪራይ ይከፈላል፤ ከ${s.pickupDays} የሥራ ቀናት በኋላ የተከፈለው ገንዘብ ለመንግሥት ገቢ ይሆናል።`, 'ያልተከፈለ አሸናፊ ጨረታ ማስከበሪያውን ያስወርሳል፤ በአንድ ቅርንጫፍ በአንድ በጀት ዓመት ሁለት ጊዜ ከተደገመ ለአንድ ዓመት በሁሉም ቅርንጫፍ ይታገዳሉ።', `ቅሬታ የአሸናፊው ማስታወቂያ ከወጣ በኋላ በ${s.complaintDays} የሥራ ቀናት ውስጥ ይቀበላል።`, 'ዕቃዎች እንደሚታዩት ይሸጣሉ።', 'ዕቃው ከመጋዘን ከመውጣቱ በፊት አስመጪው የጉምሩክ ሥነ ሥርዓት ከፈጸመ ሽያጩ ተሰርዞ የተከፈለው ገንዘብ በሙሉ ይመለሳል።']
    : ['A bid is a binding offer.', `Winners must be approved by the branch manager, then pay within ${s.paymentDays} working days and collect the goods. The manager can add ${s.extendDays} working days once, for a good reason.`, `Paid goods left in the warehouse cost storage rent. After ${s.pickupDays} more working days the money paid goes to the state.`, 'An unpaid winning bid forfeits the bid security, and two such failures at one branch in a budget year ban you from all branches for one year.', `Complaints are accepted within ${s.complaintDays} working days after the winner notice.`, 'Lots are sold as seen.', 'If the importer completes customs clearance before the goods leave the warehouse, the sale is cancelled and all money is returned.']} />;
  if (k === 'privacy') {
    const who = [s.brandName || 'Chereta', s.supportPhone, s.supportEmail, s.supportAddress].filter(Boolean).join(' · ');
    return <><Bullets icon="i-shield" items={am ? [
      'ማን ይጠብቃል፦ ' + who + '። ስለ መረጃዎ ጥያቄ ካለ በዚህ አድራሻ ያነጋግሩን።',
      'የምንሰበስበው፦ ስም፣ ስልክ ቁጥር፣ የይለፍ ቃል (በማመስጠር ብቻ)፣ የግብር ከፋይ ቁጥር (ቲን) እና የንግድ ፈቃድ ቁጥር (ሲያስፈልግ)፣ የጨረታ ዋጋዎች፣ የክፍያ ደረሰኝ እና የባንክ ማስከበሪያ ቁጥሮች፣ ቅሬታዎች፣ እና የመግቢያ ጊዜ።',
      'ለምን፦ እርስዎን ለመለየት፣ ጨረታውን ለማካሄድ፣ ክፍያና የዕቃ ርክክብን ለማረጋገጥ፣ እና በመመሪያው መሠረት ሽያጩን ለመመዝገብ ብቻ። ለማስታወቂያ አንጠቀምበትም፤ አንሸጥም።',
      'የታሸገ ዋጋ ከመክፈቻው በፊት ለማንም አይታይም። ከተከፈተ በኋላ ስምዎና ዋጋዎ ለተሳተፉት ተጫራቾች ይታያል፤ አሸናፊውም ይፋ ይደረጋል።',
      'ማን ያያል፦ ሲስተሙን የሚያስተዳድሩ የኮሚሽኑ ሠራተኞች እና እርስዎ የተወዳደሩበትን ዕቃ የሚሸጠው ቅርንጫፍ ብቻ።',
      'ለምን ያህል ጊዜ፦ የሽያጭ መዝገቦች በሕግ ለሚጠበቀው ጊዜ ይቆያሉ። ያለ ሽያጭ ተሳትፎ ያለ መለያ በጥያቄዎ ይሰረዛል።',
      'መብቶችዎ፦ በመለያዎ ገጽ ላይ "ውሂቤን አውርድ" በመጫን የያዝነውን ሁሉ ማግኘት ይችላሉ። ማስተካከል ወይም ማስሰረዝ ከፈለጉ ከላይ ባለው አድራሻ ይጠይቁ።',
      'ደኅንነት፦ ግንኙነቱ የተመሰጠረ ነው፤ ሠራተኞች ባለ ሁለት ደረጃ መግቢያ ይጠቀማሉ፤ ሁሉም ተግባር በመዝገብ ይያዛል።'
    ] : [
      'Who is responsible: ' + who + '. Contact us at these details about your data.',
      'What we keep: name, phone number, password (stored only in scrambled form), tax number (TIN) and trade licence number when a sale needs them, bids, payment receipt and bank security numbers, complaints, and sign-in times.',
      'Why: to identify you, run the auction, check payment and collection, and record the sale as the directive requires. We do not use it for advertising and we do not sell it.',
      'Nobody sees a sealed offer before the opening. After it, your name and offer are shown to the bidders who took part, and the winner is announced publicly.',
      'Who can see it: Commission staff who run the system, and the branch that sells a lot you took part in.',
      'How long: sale records are kept for as long as the law requires. An account with no sale activity is deleted when you ask.',
      'Your rights: press "Download my data" on your account page to get everything we hold. To correct or delete your data, ask us at the details above.',
      'Security: the connection is encrypted, staff sign in with two steps, and every action is logged.'
    ]} /></>;
  }
  return null;
}

const TITLES = { about: 'm_about', faq: 'm_faq', pricing: 'm_pricing', terms: 'm_terms', privacy: 'm_priv' };

export function Info({ k }) {
  const { tr, closeSheet } = useApp();
  return <PanelShell title={tr(TITLES[k])} onClose={closeSheet}><Body k={k} /></PanelShell>;
}

export function Support() {
  const { tr, settings: s, closeSheet } = useApp();
  const rows = [['sup_phone', s.supportPhone], ['sup_email', s.supportEmail], ['sup_addr', s.supportAddress]].filter((r) => r[1]);
  return (
    <PanelShell title={tr('m_support')} onClose={closeSheet}>
      {rows.length ? <><h3 className="h-title" style={{ marginTop: 0 }}>{tr('sup_t')}</h3><ul className="rows">{rows.map((r) => <li key={r[0]}><span>{tr(r[0])}</span><b>{r[1]}</b></li>)}</ul></> : <div className="empty"><Icon name="i-chat" /><p>{tr('sup_none')}</p></div>}
    </PanelShell>
  );
}
