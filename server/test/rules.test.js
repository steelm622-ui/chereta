'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), R = require('../rules');
const at = (s) => Date.parse(s + '+03:00'), day = (n) => R.ymd(n);
test('Ethiopian holidays with fixed or computable dates', () => {
  const h = (d) => R.isFixedHoliday(Date.parse(d + 'T00:00:00Z') / R.DAY);
  for (const d of ['2027-01-07', '2027-01-19', '2028-01-20', '2027-03-02', '2025-04-18', '2025-04-20', '2026-04-10', '2027-05-01', '2027-05-05', '2026-09-11', '2027-09-12', '2026-09-27', '2027-09-28']) assert.ok(h(d), d);
  for (const d of ['2027-01-08', '2027-05-28', '2027-09-11', '2026-12-25']) assert.ok(!h(d), d);
});
test('notice: seven full working days before the opening day', () => {
  assert.equal(day(R.earliestOpening(at('2026-12-14T09:00:00'), 7)), '2026-12-23');      // Mon..Tue are the seven days
  assert.equal(day(R.earliestOpening(at('2026-12-14T17:30:00'), 7)), '2026-12-24');      // published after office hours
  assert.equal(day(R.earliestOpening(at('2026-12-12T10:00:00'), 7)), '2026-12-23');      // published on a Saturday
  assert.equal(day(R.earliestOpening(at('2027-01-04T09:00:00'), 5)), '2027-01-12');      // Genna (7 Jan) is skipped
  assert.equal(day(R.earliestOpening(at('2027-03-08T09:00:00'), 5, R.parseHolidays('2027-03-10 Eid'))), '2027-03-16');
});
test('deadlines end at the close of the last working day, Addis Ababa time', () => {
  assert.equal(new Date(R.deadline(at('2026-12-23T07:40:00'), 3)).toISOString(), '2026-12-28T20:59:59.000Z');
  assert.equal(new Date(R.deadline(at('2026-12-23T00:30:00'), 1)).toISOString(), '2026-12-24T20:59:59.000Z');
  assert.equal(R.budgetYear(at('2027-07-07T23:00:00')), 2026); assert.equal(R.budgetYear(at('2027-07-08T01:00:00')), 2027);
});
test('starting price rounds', () => {
  const v = { cif: 100, dutytax: 140, fob: 80, market: 55 }, p = (b, r) => R.startingPrice(b, r, v);
  assert.equal(p('import', 1).price, 140); assert.equal(p('import', 2).price, 80); assert.equal(p('import', 3).noReserve, true);
  assert.equal(p('lowdemand', 1).price, 70); assert.equal(p('lowdemand', 1).liveOnly, true); assert.equal(p('lowdemand', 2).noReserve, true);
  assert.equal(p('market', 1).price, 55); assert.equal(p('market', 2).noReserve, true); assert.equal(p('nodata', 1).noReserve, true); assert.equal(R.startingPrice('import', 1, { cif: 5 }).error, 'need_values');
});
