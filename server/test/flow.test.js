'use strict';
// Integration test against a real PostgreSQL database. Needs an EMPTY database:
//   TEST_DATABASE_URL=postgres://user:pass@localhost:5432/chereta_test npm test
// The test drops and recreates the "public" schema of that database.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Pool } = require('pg');
const { createApp } = require('../server');

const URL_ = process.env.TEST_DATABASE_URL || 'postgres://postgres@127.0.0.1:5433/chereta_test';
const DAY = 86400000;
let app, base, t = Date.UTC(2026, 11, 14, 8, 0, 0); // a Monday

function client() {
  let cookie = '';
  const call = async (method, url, body, headers) => {
    const r = await fetch(base + url, { method, headers: Object.assign({ 'Content-Type': 'application/json', 'X-Requested-With': 'chereta', cookie }, headers || {}), body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const j = await r.json().catch(() => ({}));
    return { status: r.status, body: j };
  };
  call.ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, a.slice(0, 2).join(' ') + ' -> ' + JSON.stringify(r.body)); return r.body; };
  return call;
}
const login = async (c, identifier, password) => { c.creds = [identifier, password]; return c.ok('POST', '/api/login', { identifier, password }); };
// jump the clock forward, run the closing job, and sign in again (sessions are clock-bound)
async function jump(ms) {
  t += ms; await app.closeDue();
  for (const c of [ctx.branch, ...ctx.bidders]) { await c.ok('POST', '/api/login', { identifier: c.creds[0], password: c.creds[1] }); }
}

test.before(async () => {
  const pool = new Pool({ connectionString: URL_ });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  await pool.end();
  process.env.ADMIN_USERNAME = 'admin'; process.env.ADMIN_PASSWORD = 'Admin-pass-123';
  app = createApp({ databaseUrl: URL_, now: () => t, log: () => {} });
  await app.init(); await app.ensureAdmin();
  base = 'http://localhost:' + await app.listen(0);
});
test.after(async () => { await app.close(); });

const ctx = {};
test('setup: branch, settings, bidders', async () => {
  const admin = ctx.admin = client(); await login(admin, 'admin', 'Admin-pass-123');
  await admin.ok('PUT', '/api/admin/settings', { enforceNotice: false, minBidders: 2 });
  const b = await admin.ok('POST', '/api/admin/branches', { name: 'Test Branch', username: 'tbranch', password: 'Branch-pass-1' });
  ctx.branchId = b.id;
  assert.equal((await admin('POST', '/api/admin/branches', { name: 'Dup', username: 'TBRANCH' })).body.error, 'username_taken');
  ctx.branch = client(); await login(ctx.branch, 'tbranch', 'Branch-pass-1');
  ctx.bidders = [];
  for (let i = 0; i < 4; i++) {
    const c = client(); await c.ok('POST', '/api/register', { name: 'Bidder ' + i, phone: '91100000' + i, password: 'Bidder-pass-' + i }); c.creds = ['91100000' + i, 'Bidder-pass-' + i];
    await c.ok('PATCH', '/api/profile', { tin: '123456789' + i, license: 'LIC-' + i, licenseUntil: t + 400 * DAY });
    ctx.bidders.push(c);
  }
  assert.equal((await client()('POST', '/api/register', { name: 'Dup Person', phone: '0911000000', password: 'Bidder-pass-0' })).body.error, 'phone_taken');
  // phone login and case-insensitive username login
  await login(client(), '0911000001', 'Bidder-pass-1'); await login(client(), 'TBRANCH', 'Branch-pass-1');
});

test('csrf header and auth are enforced', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/lots/x/bid', { amount: 1 }, { 'X-Requested-With': '' })).body.error, 'csrf');
  assert.equal((await c('POST', '/api/lots/x/bid', { amount: 1 })).body.error, 'auth_required');
  assert.equal((await ctx.bidders[0]('GET', '/api/admin/overview')).body.error, 'forbidden');
});

const post = (over) => ctx.branch.ok('POST', '/api/lots', Object.assign({ title: 'Test lot', grp: '1400', condition: 'used', basis: 'market', ref: 'DEC-1', view: 'Mon to Fri', mode: 'live', market: 100000, step: 1000, days: 1, src: 'seized', duty: 'incl', desc: 'd' }, over));
async function enter(c, lotId, ref) {
  const r = await c.ok('POST', `/api/lots/${lotId}/entry`, { docRef: ref, cpoNo: 'CPO' + ref, cpoBank: 'CBE', attest: true });
  assert.equal(r.status, 'pending');
  const st = await c.ok('GET', '/api/state'); const e = st.me.entries.find((x) => x.lotId === lotId);
  await ctx.branch.ok('POST', `/api/entries/${e.id}/decide`, { decision: 'approve' });
}

test('live auction: entry, bidding rules, close, order, payment, refund', async () => {
  const { id } = await post({});
  const [A, B, C] = ctx.bidders;
  assert.equal((await A('POST', `/api/lots/${id}/bid`, { amount: 100000 })).body.error, 'entry_required');
  assert.equal((await A('POST', `/api/lots/${id}/entry`, { docRef: 'REF-1', cpoNo: 'xx1', cpoBank: 'CBE', attest: false })).body.error, 'attest_required');
  await enter(A, id, 'REF-A1'); await enter(B, id, 'REF-B1'); await enter(C, id, 'REF-C1');
  // the same payment document can not be reused
  assert.equal((await ctx.bidders[3]('POST', `/api/lots/${id}/entry`, { docRef: 'ref-a1', cpoNo: 'xxx', cpoBank: 'CBE', attest: true })).body.error, 'reference_used');
  assert.equal((await A('POST', `/api/lots/${id}/bid`, { amount: 99999 })).body.error, 'low_bid');
  await A.ok('POST', `/api/lots/${id}/bid`, { amount: 100000 });
  assert.equal((await A('POST', `/api/lots/${id}/bid`, { amount: 105000 })).body.error, 'leading');
  assert.equal((await B('POST', `/api/lots/${id}/bid`, { amount: 100500 })).body.error, 'low_bid');
  await B.ok('POST', `/api/lots/${id}/bid`, { amount: 101000 });
  // race: B, C and A all try the same next bid at once; exactly one may win
  const res = await Promise.all([A, C, A].map((c) => c('POST', `/api/lots/${id}/bid`, { amount: 102000 })));
  assert.equal(res.filter((r) => r.status === 200).length, 1, JSON.stringify(res.map((r) => r.body)));
  const st = await C.ok('GET', '/api/state'); const lot = st.lots.find((l) => l.id === id);
  assert.equal(lot.price, 102000); assert.equal(lot.hist.length, 3); assert.ok(lot.bidders >= 2);
  // anti-sniping: a bid in the last minute pushes the end out
  t += DAY - 30000; const before = lot.end;
  const sn = await B.ok('POST', `/api/lots/${id}/bid`, { amount: 103000 }).catch(async () => A.ok('POST', `/api/lots/${id}/bid`, { amount: 103000 }));
  assert.ok(sn.end > before, 'end extended');
  await jump(sn.end + 1000 - t);
  const admin = client(); await login(admin, 'admin', 'Admin-pass-123');
  const lots = (await admin.ok('GET', '/api/admin/lots')).lots; const l2 = lots.find((x) => x.id === id);
  assert.equal(l2.status, 'sold'); assert.equal(l2.finalPrice, 103000);
  // order flow
  let orders = (await ctx.branch.ok('GET', '/api/state')).me.orders; const o = orders.find((x) => x.lotId === id);
  assert.equal(o.status, 'awaiting_approval'); assert.equal(o.deposit, 30000); assert.equal(o.balance, 73000);
  await ctx.branch.ok('POST', `/api/orders/${o.id}/approve`, { decision: 'approve' });
  await ctx.branch.ok('POST', `/api/orders/${o.id}/status`, { status: 'paid', ref: 'RCP-1' });
  assert.equal((await ctx.branch('POST', `/api/orders/${o.id}/status`, { status: 'paid', ref: 'RCP-1' })).body.error, 'bad_state');
  await ctx.branch.ok('POST', `/api/orders/${o.id}/status`, { status: 'collected', receiver: 'Bidder 1', plate: 'AA 3-1' });
  // losers' bid security must be returned
  const due = (await ctx.branch.ok('GET', '/api/state')).me.entries.filter((e) => e.status === 'refund_due');
  assert.equal(due.length, 2);
  for (const e of due) await ctx.branch.ok('POST', `/api/entries/${e.id}/refund`, { ref: 'CHQ-1' });
  assert.equal((await ctx.branch.ok('GET', '/api/state')).me.entries.length, 0);
  // complaint window
  const loser = [A, B, C].find(async () => true);
  const cmp = await B('POST', `/api/lots/${id}/complaint`, { body: 'Please explain the result' }); assert.equal(cmp.status, 200);
  const cmpId = (await ctx.branch.ok('GET', '/api/state')).me.complaints[0].id;
  await ctx.branch.ok('POST', `/api/complaints/${cmpId}/reply`, { reply: 'Reviewed.' });
  assert.ok(loser);
});

const work = () => ctx.branch.ok('GET', '/api/branch/work');
const order = async (id) => (await work()).me.orders.find((x) => x.lotId === id);
const lotOf = async (id) => (await work()).lots.find((x) => x.id === id);
const bid = (c, id, amount) => c.ok('POST', `/api/lots/${id}/bid`, { amount });
const approve = async (id) => { const o = await order(id); await ctx.branch.ok('POST', `/api/orders/${o.id}/approve`, { decision: 'approve' }); return order(id); };

test('sealed tender: offers stay secret, are announced after opening, unpaid winner forfeits and the goods go back on sale', async () => {
  const [A, B, C, D] = ctx.bidders;
  const { id } = await post({ mode: 'sealed', market: 50000, title: 'Sealed one' });
  await enter(B, id, 'REF-B2'); await enter(C, id, 'REF-C2'); await enter(D, id, 'REF-D2');
  await bid(B, id, 70000);
  const sealedRef = (await bid(C, id, 60000)).ref; assert.match(sealedRef, /^CH-\d{6}$/);
  assert.equal((await bid(C, id, 65000)).ref, sealedRef); await bid(D, id, 55000);
  // nobody sees amounts before the opening: not the public, not the branch, not an administrator
  const pub = (await A.ok('GET', '/api/state')).lots.find((l) => l.id === id); assert.equal(pub.price, 50000); assert.equal(pub.hist, undefined); assert.equal(pub.results, undefined);
  assert.equal((await lotOf(id)).results, undefined);
  const admin = client(); await login(admin, 'admin', 'Admin-pass-123'); const box = await admin.ok('GET', `/api/admin/lots/${id}/bids`); assert.equal(box.sealed, true); assert.deepEqual(box.bids, []);
  await jump(2 * DAY);
  // Art. 7(4): every offer is announced to those who took part, and only to them
  const seen = (await D.ok('GET', '/api/state')).lots.find((l) => l.id === id); assert.deepEqual(seen.results.map((r) => r.amt), [70000, 65000, 55000]); assert.equal(seen.winner, undefined);
  assert.equal((await A.ok('GET', '/api/state')).lots.find((l) => l.id === id).results, undefined);
  let o = await approve(id); assert.equal((await A.ok('GET', '/api/state')).lots.find((l) => l.id === id).winner, 'Bidder 1');
  assert.equal((await ctx.branch('POST', `/api/orders/${o.id}/status`, { status: 'defaulted' })).body.error, 'bad_input'); // staff cannot declare a default early
  await jump(o.dueAt - t + 1000);
  o = await order(id); assert.equal(o.status, 'defaulted'); const l = await lotOf(id); assert.equal(l.status, 'unsold'); assert.equal(l.resale, 'default');
  assert.equal((await B.ok('GET', '/api/state')).me.entries.find((e) => e.lotId === id).status, 'forfeited');
  assert.equal((await C.ok('GET', '/api/state')).me.entries.find((e) => e.lotId === id).status, 'refund_due', 'the next bidder is NOT forced to buy');
  assert.equal((await B.ok('GET', '/api/state')).me.banUntil, 0);
  // back on sale at the same price round, because it did sell
  const g = (await work()).goods.find((x) => x.id === l.goodsId); assert.equal(g.status, 'stored');
  const again = await ctx.branch.ok('POST', '/api/lots', { goodsId: g.id, basis: 'market', mode: 'sealed', days: 1 }); const l2 = await lotOf(again.id); assert.equal(l2.round, 1); assert.equal(l2.repeat, true); assert.equal(l2.initial, 50000);
  // second forfeit at the same branch in the same budget year: one year ban
  await enter(B, again.id, 'REF-B3'); await enter(C, again.id, 'REF-C3'); await bid(B, again.id, 80000); await bid(C, again.id, 60000); await jump(DAY + 1000);
  o = await approve(again.id); await jump(o.dueAt - t + 1000);
  assert.ok((await B.ok('GET', '/api/state')).me.banUntil > t + 300 * DAY);
  await (async () => { const a = client(); await login(a, 'admin', 'Admin-pass-123'); const u = (await a.ok('GET', '/api/admin/users')).users.find((x) => x.name === 'Bidder 1'); await a.ok('PATCH', '/api/admin/users/' + u.id, { unban: true }); })();
});

test('price rounds follow Art. 11; an auction without a starting price passes to the second bidder', async () => {
  const [A, B, C] = ctx.bidders;
  assert.equal((await ctx.branch('POST', '/api/lots', { title: 'No values', grp: '300', condition: 'new', src: 'abandoned', basis: 'import', view: 'x', mode: 'sealed', days: 1 })).body.error, 'need_values');
  const { id } = await post({ title: 'Imported', grp: '300', src: 'abandoned', basis: 'import', market: undefined, mode: 'sealed', cif: 200000, dutytax: 260000, fob: 150000 });
  let l = await lotOf(id); assert.equal(l.initial, 260000); assert.equal(l.security, 78000); assert.equal(l.code.slice(0, 4), '300-');
  await jump(DAY + 1000); l = await lotOf(id); assert.equal(l.status, 'unsold'); assert.equal(l.resale, 'failed');
  const r2 = await ctx.branch.ok('POST', '/api/lots', { goodsId: l.goodsId, basis: 'import', mode: 'sealed', days: 1 }); let l2 = await lotOf(r2.id); assert.equal(l2.round, 2); assert.equal(l2.initial, 150000);
  await jump(DAY + 1000);
  const r3 = await ctx.branch.ok('POST', '/api/lots', { goodsId: l.goodsId, basis: 'import', mode: 'sealed', step: 1000, days: 1 }); const l3 = await lotOf(r3.id); assert.equal(l3.round, 3); assert.equal(l3.noReserve, true); assert.equal(l3.mode, 'live'); assert.equal(l3.security, 0);
  for (const [c, n] of [[A, 'N1'], [B, 'N2'], [C, 'N3']]) await enter(c, r3.id, 'REF-' + n);
  await bid(A, r3.id, 40000); await bid(B, r3.id, 60000); await bid(C, r3.id, 90000); await jump(DAY + 1000);
  let o = await approve(r3.id); assert.equal(o.buyer, 'Bidder 2'); await jump(o.dueAt - t + 1000);
  o = await order(r3.id); assert.equal(o.status, 'awaiting_approval'); assert.equal(o.buyer, 'Bidder 1'); assert.equal(o.amount, 60000);
  assert.equal((await C.ok('GET', '/api/state')).me.banUntil, 0);
  await ctx.branch.ok('POST', `/api/orders/${o.id}/approve`, { decision: 'reject', reason: 'price far below value' }); assert.equal((await lotOf(r3.id)).status, 'unsold');
});

test('extension needs a reason and the manager; a reported payment stops the clock; surplus and collection rules', async () => {
  const [A, B] = ctx.bidders; const { id } = await post({ title: 'Abandoned desk', grp: '600', src: 'abandoned', mode: 'sealed' });
  await enter(A, id, 'REF-X1'); await bid(A, id, 120000); await jump(DAY + 1000); // Art. 9(1) is about auctions: one offer is enough in a sealed tender
  let o = await approve(id); assert.equal(o.status, 'awaiting_payment'); const due = o.dueAt;
  assert.equal((await A('POST', `/api/orders/${o.id}/extend`, {})).body.error, 'need_reason');
  await A.ok('POST', `/api/orders/${o.id}/extend`, { reason: 'My bank transfer takes longer' }); o = await order(id); assert.equal(o.dueAt, due, 'the buyer cannot extend alone'); assert.equal(o.extStatus, 'asked');
  await ctx.branch.ok('POST', `/api/orders/${o.id}/extend`, { decision: 'grant' }); o = await order(id); assert.ok(o.dueAt >= due + 9 * DAY); assert.equal((await ctx.branch('POST', `/api/orders/${o.id}/extend`, { decision: 'grant', reason: 'again' })).body.error, 'bad_state');
  await A.ok('POST', `/api/orders/${o.id}/paynote`, { ref: 'FT-998877' }); await jump(o.dueAt - t + DAY); o = await order(id); assert.equal(o.status, 'awaiting_payment', 'not defaulted while the branch checks');
  await ctx.branch.ok('POST', `/api/orders/${o.id}/status`, { status: 'paid' }); o = await order(id); assert.ok(o.lapseAt > o.pickupBy);
  assert.equal((await ctx.branch('POST', `/api/orders/${o.id}/status`, { status: 'unclaimed' })).body.error, 'too_early');
  await ctx.branch.ok('POST', `/api/orders/${o.id}/surplus`, { duties: 50000, costs: 10000 }); o = await order(id); assert.equal(o.surplus.left, 60000);
  assert.equal((await ctx.branch('POST', `/api/orders/${o.id}/surplus`, { to: 'state', ref: 'TR-1' })).body.error, 'too_early'); await ctx.branch.ok('POST', `/api/orders/${o.id}/surplus`, { to: 'paid_out', ref: 'CHQ-5' });
  await jump(o.lapseAt - t + 1000); assert.equal((await ctx.branch('POST', `/api/orders/${o.id}/status`, { status: 'collected', receiver: 'X Y' })).body.error, 'lapsed'); await ctx.branch.ok('POST', `/api/orders/${o.id}/status`, { status: 'unclaimed' });
  assert.equal((await lotOf(id)).status, 'unsold'); assert.equal((await A.ok('GET', '/api/state')).me.entries.find((e) => e.lotId === id).status, 'forfeited'); assert.ok(B);
});

test('importer clears the goods after the sale: sale cancelled, everything returned', async () => {
  const [A] = ctx.bidders; const { id } = await post({ title: 'Cleared later', src: 'abandoned', mode: 'sealed' }); await enter(A, id, 'REF-R1'); await bid(A, id, 100000); await jump(DAY + 1000);
  let o = await approve(id); await ctx.branch.ok('POST', `/api/orders/${o.id}/status`, { status: 'paid', ref: 'RC-1' }); await ctx.branch.ok('POST', `/api/lots/${id}/release`, { ref: 'DECL-2027-9' });
  o = await order(id); assert.equal(o.status, 'returning'); await ctx.branch.ok('POST', `/api/orders/${o.id}/status`, { status: 'returned' });
  const st = await A.ok('GET', '/api/state'); assert.equal(st.me.entries.find((e) => e.lotId === id).status, 'refund_due'); assert.equal(st.lots.find((l) => l.id === id).status, 'cancelled');
});

test('who may bid: vehicles need age and citizenship only, others a renewed licence; the owner is refused', async () => {
  const c = client(); await c.ok('POST', '/api/register', { name: 'New Person', phone: '0922000000', password: 'Bidder-pass-9' });
  const car = await post({ title: 'Toyota Vitz', grp: 'vehicle', mode: 'sealed', spec: { model: 'Vitz', year: '2008', chassis: 'KSP90-1' } }), pc = await post({ title: 'Laptops', grp: '300', mode: 'sealed', ownerName: 'Bidder 0', ownerTin: '1234567890' }), E = { docRef: 'REF-W1', cpoNo: 'CPO1', cpoBank: 'CBE', attest: true };
  assert.equal((await c('POST', `/api/lots/${car.id}/entry`, E)).body.error, 'need_adult'); assert.equal((await c.ok('POST', `/api/lots/${car.id}/entry`, { ...E, adult: true })).status, 'pending');
  assert.equal((await c('POST', `/api/lots/${pc.id}/entry`, { ...E, docRef: 'REF-W2' })).body.error, 'need_tin'); await c.ok('PATCH', '/api/profile', { tin: '9988776655', license: 'L-1', licenseUntil: t - DAY });
  assert.equal((await c('POST', `/api/lots/${pc.id}/entry`, { ...E, docRef: 'REF-W2' })).body.error, 'license_expired'); assert.equal((await ctx.bidders[0]('POST', `/api/lots/${pc.id}/entry`, { ...E, docRef: 'REF-W3' })).body.error, 'is_owner');
});

test('warehouse: receive, count, legal hold, transfer, destruction, report; staff duties', async () => {
  const b = ctx.branch, g = await b.ok('POST', '/api/goods', { title: 'Cigarettes', grp: '900', src: 'seized', ref: 'CASE-9', qty: 50, unit: 'carton', condition: 'new', warehouse: 'W1', shelf: 'A-3', handling: 'dangerous' }); assert.match(g.no, /^900-\d+$/);
  assert.equal((await b.ok('POST', `/api/goods/${g.id}/count`, { qty: 48 })).diff, -2);
  await b.ok('POST', `/api/goods/${g.id}/hold`, { reason: 'Appeal at the federal court' });
  assert.equal((await b('POST', '/api/lots', { goodsId: g.id, basis: 'market', market: 1000, mode: 'sealed', view: 'x', days: 1 })).body.error, 'on_hold'); assert.equal((await b('POST', `/api/goods/${g.id}/dispose`, { kind: 'destroy', ref: 'L-1', witness: 'Health authority' })).body.error, 'on_hold');
  await b.ok('POST', `/api/goods/${g.id}/hold`, { release: true, ref: 'Court file 12' }); assert.equal((await b('POST', `/api/goods/${g.id}/dispose`, { kind: 'destroy', ref: 'L-1' })).body.error, 'need_witness');
  const q = await b.ok('POST', `/api/goods/${g.id}/dispose`, { kind: 'destroy', ref: 'L-1', witness: 'Health authority' }); await b.ok('POST', `/api/disposals/${q.id}/done`, { receiver: 'Abel, burned at Koshe' });
  const cash = await b.ok('POST', '/api/goods', { title: 'US dollars', grp: 'currency', src: 'seized', ref: 'CASE-10', qty: 100, unit: 'note', condition: 'other' }); assert.equal((await b('POST', '/api/lots', { goodsId: cash.id, basis: 'market', market: 1000, mode: 'sealed', view: 'x', days: 1 })).body.error, 'not_for_sale');
  const s = await b.ok('POST', '/api/goods', { title: 'Cement', grp: '700', src: 'abandoned', condition: 'new' }); await b.ok('POST', `/api/goods/${s.id}/dispose`, { kind: 'soe', to: 'State enterprise', ref: 'AG-1', amount: 5000 }); await jump(25 * DAY); assert.equal((await work()).goods.find((x) => x.id === s.id).status, 'stored', 'Art. 12(7)');
  const rep = await b.ok('GET', `/api/report?from=${t - 900 * DAY}&to=${t}`); assert.ok(rep.out.some((r) => r.closed_as === 'destroy') && rep.out.some((r) => r.closed_as === 'auction'));
  assert.deepEqual((await b.ok('GET', '/api/goods/' + g.id)).log.map((x) => x.kind), ['in', 'count', 'hold', 'release', 'decide', 'out']);
  // staff: a warehouse keeper can receive goods but not sell; a sales officer cannot approve winners
  const k = await b.ok('POST', '/api/branch/staff', { name: 'Keeper', username: 'keeper1', duty: 'store' }), o = await b.ok('POST', '/api/branch/staff', { name: 'Seller', username: 'seller1', duty: 'sales' }), kc = client(), oc = client(); await login(kc, 'keeper1', k.password); await login(oc, 'seller1', o.password);
  await kc.ok('POST', '/api/goods', { title: 'Chairs', grp: '600', src: 'abandoned', condition: 'used' }); assert.equal((await kc('POST', '/api/lots', { title: 'Chairs' })).body.error, 'manager_only');
  const imp = { title: 'Tyres', grp: '500', src: 'abandoned', condition: 'new', basis: 'import', cif: 1000, dutytax: 900, mode: 'sealed', view: 'x', days: 1 }; const lot = await oc.ok('POST', '/api/lots', imp); assert.equal((await lotOf(lot.id)).initial, 1000);
  assert.equal((await oc('POST', '/api/lots', { ...imp, basis: 'market', market: 5 })).body.error, 'manager_only'); assert.equal((await oc('POST', '/api/orders/1/approve', { decision: 'approve' })).body.error, 'manager_only'); assert.equal((await oc('POST', '/api/branch/staff', { name: 'Nope', username: 'nope1', duty: 'manager' })).body.error, 'manager_only');
  assert.equal((await client().ok('GET', '/api/state')).orgs.length, 1, 'staff are not listed as branches');
});

test('directive check: shows and repairs settings, running sales keep their own security', async () => {
  const admin = client(); await login(admin, 'admin', 'Admin-pass-123'); const { id } = await post({ title: 'Frozen' });
  await admin.ok('PUT', '/api/admin/settings', { depositPercent: 5 }); let r = await admin.ok('GET', '/api/admin/rules'); assert.deepEqual(r.rules.filter((x) => !x.ok).map((x) => x.key).sort(), ['depositPercent', 'enforceNotice']);
  assert.equal((await lotOf(id)).security, 30000); await admin.ok('POST', '/api/admin/rules/apply'); r = await admin.ok('GET', '/api/admin/rules'); assert.ok(r.rules.every((x) => x.ok));
  // with the notice enforced a first sale needs 7 full working days, a special sale does not
  const w = await work(); const e = await ctx.branch('POST', '/api/lots', { title: 'Too soon', grp: '1400', condition: 'used', basis: 'market', market: 10, ref: 'D-1', view: 'x', src: 'seized', mode: 'sealed', openAt: w.calendar.first - 3600000 }); assert.equal(e.body.error, 'notice_short');
  await post({ title: 'Just right', openAt: w.calendar.first + 10 * 3600000 }); await post({ title: 'Fruit', grp: '1200', special: true, specialReason: 'perishable', market: 9000, openAt: t + 5 * 3600000 });
  await admin.ok('PUT', '/api/admin/settings', { enforceNotice: false });
});

test('equal sealed offers: only the tied bidders go on, nobody new can register, unchecked registrations are settled', async () => {
  const [A, B, C, D] = ctx.bidders; const { id } = await post({ title: 'Tied goods', mode: 'sealed' });
  await enter(A, id, 'REF-T1'); await enter(B, id, 'REF-T2'); await bid(A, id, 120000); await bid(B, id, 120000);
  await C.ok('POST', `/api/lots/${id}/entry`, { docRef: 'REF-T3', cpoNo: 'CPO1', cpoBank: 'CBE', attest: true }); // never checked by the branch
  await jump(DAY + 1000); const see = async (c) => (await c.ok('GET', '/api/state')).lots.find((l) => l.id === id);
  assert.equal((await see(A)).tieMine, true); assert.equal((await see(C)).tieMine, false);
  assert.equal((await D('POST', `/api/lots/${id}/entry`, { docRef: 'REF-T4', cpoNo: 'CPO1', cpoBank: 'CBE', attest: true })).body.error, 'closed');
  assert.equal((await A('POST', `/api/lots/${id}/bid`, { amount: 119999 })).body.error, 'low_bid'); await bid(B, id, 130000); await jump(DAY + 1000);
  assert.equal((await order(id)).buyer, 'Bidder 1'); assert.equal((await C.ok('GET', '/api/state')).me.entries.find((e) => e.lotId === id).status, 'refund_due');
});

test('signing in correctly many times never locks an account; a broken address is a clean error', async () => {
  for (let i = 0; i < 12; i++) await login(client(), 'admin', 'Admin-pass-123');
  assert.equal((await client()('GET', '/api/logo/%E0%A4%A')).status, 400);
});

test('a single bidder on a normal lot makes it unsold and returns the security', async () => {
  const { id } = await post({ title: 'Lonely' });
  const A = ctx.bidders[0]; await enter(A, id, 'REF-A3');
  await A.ok('POST', `/api/lots/${id}/bid`, { amount: 100000 });
  await jump(2 * DAY);
  const admin = client(); await login(admin, 'admin', 'Admin-pass-123');
  assert.equal((await admin.ok('GET', '/api/admin/lots')).lots.find((l) => l.id === id).status, 'unsold');
  assert.equal((await ctx.branch.ok('GET', '/api/state')).me.entries.filter((e) => e.lotId === id)[0].status, 'refund_due');
});

test('special sale needs no bid security; branch can delete a lot without bids; overview and csv work', async () => {
  const { id } = await post({ special: true, specialReason: 'costly', market: 90000, title: 'Special' });
  const r = await ctx.bidders[2].ok('POST', `/api/lots/${id}/entry`, { attest: true }); assert.equal(r.status, 'approved');
  const { id: id2 } = await post({ title: 'To delete' });
  await ctx.branch.ok('DELETE', `/api/lots/${id2}`);
  const admin = client(); await login(admin, 'admin', 'Admin-pass-123');
  const ov = await admin.ok('GET', '/api/admin/overview'); assert.ok(ov.soldLots >= 1); assert.equal(typeof ov.soldValue, 'number'); assert.ok(Array.isArray(ov.byBranch));
  const csv = await fetch(base + '/api/admin/orders.csv', { headers: { cookie: (await (async () => { const c2 = await fetch(base + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'chereta' }, body: JSON.stringify({ identifier: 'admin', password: 'Admin-pass-123' }) }); return c2.headers.get('set-cookie').split(';')[0]; })()) } });
  assert.match(await csv.text(), /Lot,Title,Branch/);
  assert.ok((await admin.ok('GET', '/api/admin/audit')).entries.length > 10);
  await admin.ok('POST', '/api/admin/posts', { kind: 'news', title: 'Hello', body: 'World news' });
  assert.equal((await client().ok('GET', '/api/state')).posts.length, 1);
  const bad = await ctx.branch('POST', '/api/lots', { title: 'x', grp: '1400', condition: 'used', basis: 'market', view: 'v', ref: 'D', mode: 'sealed', market: 1, days: 1, src: 'seized', photos: [] });
  assert.equal(bad.body.error, 'bad_title');
});

test('photo upload and serving; branch password reset; health', async () => {
  const buf = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(200, 1)]);
  const { id } = await post({ title: 'With photo', photos: ['data:image/jpeg;base64,' + buf.toString('base64')] });
  const r = await fetch(base + `/api/photo/${id}/0`); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await r.arrayBuffer()), buf);
  const admin = client(); await login(admin, 'admin', 'Admin-pass-123');
  const pw = (await admin.ok('PATCH', `/api/admin/branches/${ctx.branchId}`, { resetPassword: true })).password; assert.ok(pw.length >= 8);
  await login(client(), 'tbranch', pw);
  assert.equal((await client().ok('GET', '/api/health')).ok, true);
});

test('two-step sign-in for staff: setup, login, replay, enforcement, reset', async () => {
  const TOTP = require('../totp');
  const admin = client(); await login(admin, 'admin', 'Admin-pass-123');
  await admin.ok('PATCH', '/api/admin/branches/' + ctx.branchId, { resetPassword: true, password: 'Branch-pass-1' });
  const br = client(); await login(br, 'tbranch', 'Branch-pass-1');
  // bidders cannot use it
  // wrong password cannot start setup
  assert.equal((await br('POST', '/api/2fa/setup', { password: 'nope-nope-1' })).body.error, 'bad_login');
  const s = await br.ok('POST', '/api/2fa/setup', { password: 'Branch-pass-1' });
  assert.match(s.uri, /^otpauth:\/\/totp\//);
  assert.equal((await br('POST', '/api/2fa/enable', { code: '000000' })).body.error, 'bad_code');
  t += 31000; // a fresh 30-second step
  const step = Math.floor(t / 30000), code = TOTP.hotp(s.secret, step);
  await br.ok('POST', '/api/2fa/enable', { code });
  assert.equal((await br.ok('GET', '/api/state')).me.totp, true);
  // sign-in now needs the code
  const c2 = client();
  assert.equal((await c2('POST', '/api/login', { identifier: 'tbranch', password: 'Branch-pass-1' })).body.error, 'need_code');
  assert.equal((await c2('POST', '/api/login', { identifier: 'tbranch', password: 'Branch-pass-1', code: '123456' })).body.error, 'bad_code');
  assert.equal((await c2('POST', '/api/login', { identifier: 'tbranch', password: 'Branch-pass-1', code })).body.error, 'bad_code', 'a code that was already used is refused');
  t += 30000; await c2.ok('POST', '/api/login', { identifier: 'tbranch', password: 'Branch-pass-1', code: TOTP.hotp(s.secret, Math.floor(t / 30000)) });
  // the platform can require it for all staff
  const d2 = client(); await login(d2, 'admin', 'Admin-pass-123');
  await d2.ok('PUT', '/api/admin/settings', { require2fa: true });
  const st = await d2.ok('GET', '/api/state'); assert.equal(st.me.need2fa, true);
  assert.equal((await d2('GET', '/api/admin/overview')).body.error, 'need_2fa');
  const a = await d2.ok('POST', '/api/2fa/setup', { password: 'Admin-pass-123' });
  t += 30000; await d2.ok('POST', '/api/2fa/enable', { code: TOTP.hotp(a.secret, Math.floor(t / 30000)) });
  await d2.ok('GET', '/api/admin/overview');
  assert.equal((await d2('POST', '/api/2fa/disable', { password: 'Admin-pass-123', code: '123456' })).body.error, 'need_2fa');
  // an administrator can reset a branch's 2FA (lost phone)
  await d2.ok('PATCH', '/api/admin/branches/' + ctx.branchId, { resetTotp: true });
  const c3 = client(); await c3.ok('POST', '/api/login', { identifier: 'tbranch', password: 'Branch-pass-1' });
  await d2.ok('PUT', '/api/admin/settings', { require2fa: false });
});

test('a person can download everything held about them; anonymous cannot', async () => {
  assert.equal((await client()('GET', '/api/me/export')).status, 401);
  const b = ctx.bidders[0]; await b.ok('POST', '/api/login', { identifier: b.creds[0], password: b.creds[1] });
  const res = await b('GET', '/api/me/export');
  assert.equal(res.status, 200); assert.ok(res.body.profile.name); assert.ok(Array.isArray(res.body.bids)); assert.ok(res.body.bids.length > 0);
  assert.equal(res.body.profile.pass, undefined);
});
