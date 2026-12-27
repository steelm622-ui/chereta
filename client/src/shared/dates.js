// Dates in Addis Ababa time. In Amharic: the Ethiopian calendar, and the Ethiopian clock next to the 24-hour time.
const TZ = 'Africa/Addis_Ababa';
const mk = (loc, o) => { try { return new Intl.DateTimeFormat(loc, { timeZone: TZ, ...o }); } catch (_) { return null; } };
const EN = mk('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), ENW = mk('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), HM = mk('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const ETH = mk('en-u-ca-ethiopic', { day: 'numeric', month: 'numeric', year: 'numeric' });
const MON = ['መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት', 'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜን'], DOW = ['እሑድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ'];
export function ethDate(ts) { const p = {}; for (const x of ETH.formatToParts(new Date(ts))) p[x.type] = x.value; return { d: Number(p.day), m: Number(p.month), y: parseInt(p.year || p.relatedYear, 10) }; }
export function day(ts, lang, week) {
  if (!ts) return '-';
  if (lang !== 'am') return (week ? ENW : EN).format(new Date(ts));
  const e = ethDate(ts); return (week ? DOW[new Date(ts + 3 * 3600000).getUTCDay()] + '፣ ' : '') + MON[e.m - 1] + ' ' + e.d + ' ቀን ' + e.y;
}
export function time(ts, lang) {
  const t = HM.format(new Date(ts)); if (lang !== 'am') return t;
  const h = Number(t.slice(0, 2)), eh = ((h + 5) % 12) + 1; return (h < 6 ? 'ከሌሊቱ ' : h < 12 ? 'ከጠዋቱ ' : h < 18 ? 'ከቀኑ ' : 'ከምሽቱ ') + eh + ':' + t.slice(3) + ' (' + t + ')';
}
export const dayTime = (ts, lang, week) => (ts ? day(ts, lang, week) + (lang === 'am' ? ' ' : ', ') + time(ts, lang) : '-');
export const left = (ts, now, lang) => { const h = Math.floor((ts - now) / 3600000), am = lang === 'am'; if (h < 0) return am ? 'ጊዜው አልፏል' : 'overdue'; if (h < 24) return am ? h + ' ሰዓት ቀርቷል' : h + ' h left'; const d = Math.floor(h / 24); return am ? d + ' ቀን ቀርቷል' : d + (d === 1 ? ' day left' : ' days left'); };
