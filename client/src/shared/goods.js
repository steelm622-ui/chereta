// Names used by every screen. Groups and codes come from form 08 of the 2014 E.C. warehouse manual, detail fields from form 09.
export const GROUPS = [
  ['vehicle', 'Vehicle', 'ተሽከርካሪ'], ['100', 'Textiles and clothing', 'ጨርቃጨርቅና አልባሳት'], ['200', 'Used clothes and shoes', 'ያገለገለ ጨርቅና ጫማ'], ['300', 'Electronics and appliances', 'የኤሌክትሮኒክስ መሣሪያዎችና መገልገያዎች'],
  ['400', 'Medical items, medicines, chemicals', 'የሕክምና መገልገያ፣ መድኃኒትና ኬሚካል'], ['500', 'Vehicle spare parts', 'የተሽከርካሪ መለዋወጫ'], ['600', 'Home and office items', 'የቤትና የቢሮ ዕቃዎች'], ['700', 'Construction tools and metal', 'የግንባታ መሣሪያዎችና ብረታ ብረት'],
  ['800', 'Stationery and calculators', 'የጽሕፈትና የሂሳብ መሣሪያዎች'], ['900', 'Tobacco', 'ትምባሆና የትምባሆ ውጤቶች'], ['1000', 'Alcohol and drinks', 'አልኮልና የአልኮል መጠጦች'], ['1100', 'Wood and wood products', 'እንጨትና የእንጨት ውጤቶች'],
  ['1200', 'Food', 'ምግብና የምግብ ውጤቶች'], ['1300', 'Cosmetics and cleaning', 'ኮስሞቲክስና የንጽሕና ዕቃዎች'], ['1400', 'Other goods', 'ሌሎች ዕቃዎች'], ['livestock', 'Live animals', 'የቁም እንስሳት'],
  ['precious', 'Gold and precious minerals', 'ወርቅና የከበሩ ማዕድናት'], ['currency', 'Foreign currency', 'የውጭ ሀገር ገንዘብ'], ['heritage', 'Possible heritage item', 'ቅርስ ሊሆን የሚችል ዕቃ'],
];
const G = Object.fromEntries(GROUPS.map((g) => [g[0], g]));
export const groupName = (k, lang) => (G[k] ? G[k][lang === 'am' ? 2 : 1] : k);
export const SPEC = { brand: ['Brand', 'ማርክ'], model: ['Model', 'ሞዴል'], weight: ['Weight', 'ክብደት'], year: ['Year made', 'የምርት ዘመን'], origin: ['Country of origin', 'የሥሪት ሀገር'], serial: ['Serial or part number', 'ሴሪያል/መለያ ቁጥር'], chassis: ['Chassis number', 'የሻንሲ ቁጥር'], engine: ['Engine number', 'የሞተር ቁጥር'], cc: ['CC or load capacity', 'ሲሲ ወይም የመጫን አቅም'], plate: ['Plate number', 'የሰሌዳ ቁጥር'], size: ['Size or content', 'መጠን'] };
export const specFor = (g) => (g === 'vehicle' ? ['brand', 'model', 'year', 'origin', 'chassis', 'engine', 'cc', 'plate'] : g === '300' ? ['brand', 'model', 'serial', 'year', 'origin'] : g === '500' ? ['brand', 'model', 'serial', 'origin'] : ['100', '200', '1000', '1200', '1300', '900'].includes(g) ? ['brand', 'size', 'origin', 'weight'] : g === 'livestock' ? ['weight'] : ['brand', 'model', 'year', 'origin', 'weight']);
const pick = (m) => (k, lang) => (m[k] ? m[k][lang === 'am' ? 1 : 0] : k || '-');
export const CONDITION = { new: ['New', 'አዲስ'], used: ['Used', 'ያገለገለ'], damaged: ['Damaged', 'የተጎዳ'], other: ['Other', 'ሌላ'] };
export const HANDLING = { normal: ['Normal', 'መደበኛ'], perishable: ['Spoils quickly', 'በቀላሉ የሚበላሽ'], livestock: ['Live animals', 'የቁም እንስሳት'], dangerous: ['Dangerous or flammable', 'አደገኛ ወይም ተቀጣጣይ'], cold: ['Needs cold storage', 'ማቀዝቀዣ የሚፈልግ'], valuable: ['Valuable, keep locked', 'ውድ ዕቃ፣ በጥንቃቄ የሚጠበቅ'] };
export const SRC = { seized: ['Confiscated', 'የተወረሰ'], abandoned: ['Abandoned', 'የተተወ'], uncleared: ['Abandoned (not cleared in time)', 'የተተወ (በጊዜው ያልወጣ)'] };
export const SPECIAL = { perishable: ['It spoils quickly', 'በቀላሉ የሚበላሽ ነው'], livestock: ['Live animals', 'የቁም እንስሳት ናቸው'], costly: ['Keeping it is expensive', 'ማቆየቱ ከፍተኛ ወጪ ያስከትላል'], soe: ['It cannot be transferred to a state enterprise for payment', 'ለመንግሥት የልማት ድርጅት በክፍያ ሊተላለፍ አይችልም'] };
export const WAY = { auction: ['Tender or auction', 'በጨረታ ሽያጭ'], special: ['Special sale', 'በልዩ ሽያጭ'], soe: ['To a state enterprise, paid', 'ለመንግሥት የልማት ድርጅት በክፍያ'], gov: ['To a government office, free', 'ለመንግሥት መሥሪያ ቤት ያለ ክፍያ'], charity: ['To a charity', 'ለበጎ አድራጎት ድርጅት'], nbe: ['To the National Bank', 'ለብሔራዊ ባንክ'], heritage: ['To the heritage authority', 'ለቅርስ ባለሥልጣን'], destroy: ['Destroyed', 'በማውደም'], return: ['Returned to the owner', 'ለባለቤቱ የተመለሰ'] };
export const conditionName = pick(CONDITION), handlingName = pick(HANDLING), srcName = pick(SRC), specialName = pick(SPECIAL), wayName = pick(WAY), specName = pick(SPEC);
export const money = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const digits = (v) => Number(String(v || '').replace(/[^\d]/g, '')) || 0;
export const UNITS = [['pcs', 'Pieces', 'ፍሬ'], ['kg', 'Kilograms', 'ኪሎ ግራም'], ['quintal', 'Quintals', 'ኩንታል'], ['litre', 'Litres', 'ሊትር'], ['metre', 'Metres', 'ሜትር'], ['carton', 'Cartons', 'ካርቶን'], ['set', 'Sets', 'ስብስብ'], ['head', 'Animals', 'በራስ']];
export const unitName = (u, lang) => { const x = UNITS.find((k) => k[0] === u); return x ? (lang === 'am' ? x[2] : x[1].toLowerCase()) : u; };
