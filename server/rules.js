'use strict';
/*
  The rules of the draft "Customs goods disposal directive No. ../2019 E.C." as pure functions, so they can be
  read next to the text and tested without a database. "Art." numbers in comments refer to that draft.
  All day arithmetic uses Addis Ababa local time (UTC+3, no daylight saving).
*/
const DAY = 86400000, H = 3600000, TZ = 3 * H;

// Values the draft directive fixes. Administrators can still edit them in Settings; the "Directive check" page
// compares the live settings with this table and can restore it in one step.
const DIRECTIVE = {
  depositPercent: ['30', '6(5)', 'Bid security, % of the starting price'],
  docFee: ['400', '7(1)', 'Tender document price, ETB, not refundable'],
  noticeFirst: ['7', '6(3)(a)', 'Notice before a first sale, working days'],
  noticeRepeat: ['5', '6(3)(b)', 'Notice before a second sale, working days'],
  enforceNotice: ['1', '6(3)', 'Notice period is enforced'],
  minBidders: ['2', '9(1), 10(2)', 'Minimum bidders in an open-cry auction or special sale'],
  paymentDays: ['3', '12(1)', 'Time to pay and collect, working days'],
  extendDays: ['7', '12(1)', 'One extension by the branch manager, working days'],
  pickupDays: ['15', '12(4)', 'Paid goods not collected are forfeited after, working days'],
  complaintDays: ['3', '7(12)', 'Time to complain after the winner notice, working days'],
  specialMax: ['300000', '10(1)', 'Special sale limit, ETB'],
  noLicenceMax: ['100000', '10(1)(a)', 'Special sale without a trade licence up to, ETB'],
  buyerFeePercent: ['0', '-', 'Extra buyer fee, % (the draft provides for none)'],
};

/* ---------- calendar ---------- */
const dayNo = (ts) => Math.floor((ts + TZ) / DAY);       // local calendar day as a number
const dayStart = (n) => n * DAY - TZ;                    // local midnight
const dayEnd = (n) => dayStart(n + 1) - 1000;            // 23:59:59 local
const ymd = (n) => new Date(n * DAY).toISOString().slice(0, 10);
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const easterCache = new Map();
function orthodoxEaster(y) { // day number of Fasika (Julian computus, shifted to the Gregorian calendar)
  if (!easterCache.has(y)) {
    const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7, f = d + e + 114;
    easterCache.set(y, Date.UTC(y, Math.floor(f / 31) - 1, (f % 31) + 1) / DAY + 13);
  }
  return easterCache.get(y);
}
// Holidays with a fixed or computable date under Proclamation 1334/2024. The three Islamic holidays follow the moon
// and are typed in by an administrator (Settings, "holidays").
function isFixedHoliday(n) {
  const dt = new Date(n * DAY), y = dt.getUTCFullYear(), md = (dt.getUTCMonth() + 1) * 100 + dt.getUTCDate(), before = leap(y + 1) ? 1 : 0;
  if (md === 107 || md === 302 || md === 501 || md === 505) return true;       // Genna, Adwa, Labour, Patriots
  if (md === (leap(y) ? 120 : 119)) return true;                               // Timket
  if (md === 911 + before || md === 927 + before) return true;                 // Enkutatash, Meskel
  const e = orthodoxEaster(y); return n === e || n === e - 2;                  // Fasika, Siklet
}
const parseHolidays = (text) => new Set(String(text || '').match(/\d{4}-\d{2}-\d{2}/g) || []);
const isWorkDay = (n, hol) => { const w = (((n + 4) % 7) + 7) % 7; return w !== 0 && w !== 6 && !isFixedHoliday(n) && !(hol && hol.has(ymd(n))); };
const plusWork = (n, k, hol) => { let d = n; while (k > 0) { d++; if (isWorkDay(d, hol)) k--; } return d; };
// "within k working days": until the end of the k-th working day after ts
const deadline = (ts, k, hol) => dayEnd(plusWork(dayNo(ts), k, hol));
// Art. 6(3): the notice must be public for k consecutive working days BEFORE the opening day. The day of publication
// counts only if it is itself a working day and the notice is out before offices close at 17:00.
function earliestOpening(ts, k, hol) {
  let d = dayNo(ts); const hour = ((ts + TZ) % DAY) / H;
  if (!isWorkDay(d, hol) || hour >= 17) d = plusWork(d, 1, hol);
  return plusWork(d, k, hol);
}
const workDaysFrom = (n, count, hol) => { const out = []; let d = n; while (out.length < count) { if (isWorkDay(d, hol)) out.push(dayStart(d)); d++; } return out; };
// Budget year starts on Hamle 1 (8 July)
const budgetYear = (ts) => { const d = new Date(ts + TZ), y = d.getUTCFullYear(); return (d.getUTCMonth() + 1) * 100 + d.getUTCDate() >= 708 ? y : y - 1; };
const addMonths = (ts, m) => { const d = new Date(ts); d.setUTCMonth(d.getUTCMonth() + m); return d.getTime(); };

/* ---------- starting price, Art. 4(3) and 11 ---------- */
const BASES = ['import', 'lowdemand', 'market', 'nodata'];
// round: 1 = first time on sale, 2 = did not sell once, ...  Returns { price, noReserve, liveOnly } or { error }
function startingPrice(basis, round, v) {
  const n = (x) => (Number.isInteger(x) && x > 0 ? x : 0), none = { price: 0, noReserve: true, liveOnly: true };
  if (basis === 'nodata') return none;                                          // 4(3) no data for a price: auction without one
  if (basis === 'import') {
    if (round >= 3) return none;                                                // 11(4)
    if (!n(v.cif) || !n(v.dutytax)) return { error: 'need_values' };
    if (round === 1) return { price: Math.max(v.cif, v.dutytax), noReserve: false }; // 11(2) the higher of the two
    if (!n(v.fob)) return { error: 'need_fob' };
    return { price: Math.min(v.cif, v.dutytax, v.fob), noReserve: false };      // 11(3) the lowest of the three
  }
  if (basis === 'lowdemand') {
    if (round >= 2) return none;                                                // 11(6)
    if (!n(v.cif)) return { error: 'need_cif' };
    return { price: Math.ceil(v.cif * 0.7), noReserve: false, liveOnly: true }; // 11(5) CIF less 30%
  }
  if (basis === 'market') {
    if (round >= 2) return none;                                                // 11(9)
    if (!n(v.market)) return { error: 'bad_price' };
    return { price: v.market, noReserve: false };                               // 11(7) local market price
  }
  return { error: 'need_basis' };
}

/* ---------- who may take part, Art. 6(5) and 10(1) ---------- */
function requirements(lot, noLicenceMax) {
  const small = !!lot.special && lot.initial <= noLicenceMax, vehicle = lot.cat === 'vehicle';
  return { doc: !lot.special, tin: !small && !vehicle, license: !small && !vehicle, adult: vehicle };
}

/* ---------- goods groups: manual form 08 plus the kinds the directive treats separately ---------- */
const GROUPS = { vehicle: 'vehicle', 100: 'clothing', 200: 'clothing', 300: 'electronics', 400: 'goods', 500: 'parts', 600: 'furniture', 700: 'machinery', 800: 'goods', 900: 'goods', 1000: 'food', 1100: 'machinery', 1200: 'food', 1300: 'goods', 1400: 'goods', livestock: 'goods', precious: 'goods', currency: 'goods', heritage: 'goods' };
const SPEC = ['brand', 'model', 'weight', 'year', 'origin', 'serial', 'chassis', 'engine', 'cc', 'plate', 'size'];

module.exports = { DAY, H, TZ, DIRECTIVE, dayNo, dayStart, dayEnd, ymd, isWorkDay, isFixedHoliday, parseHolidays, plusWork, deadline, earliestOpening, workDaysFrom, budgetYear, addMonths, BASES, startingPrice, requirements, GROUPS, SPEC };
