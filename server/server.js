'use strict';
/*
  Chereta backend: Node.js + PostgreSQL (node-postgres).
  Serves the React apps from client/dist and the JSON API under /api.
  Configuration (environment): DATABASE_URL (required), PORT, ADMIN_USERNAME, ADMIN_PASSWORD,
  COOKIE_SECURE=1 (behind HTTPS), DATABASE_SSL=1, PG_POOL_MAX. All data lives in PostgreSQL.
*/
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { createDb } = require('./db');
const R = require('./rules');
const warehouse = require('./warehouse');
const TOTP = require('./totp');

const DAY = 86400000;
const CATS = ['vehicle', 'machinery', 'electronics', 'furniture', 'power', 'parts', 'goods', 'houses', 'battery', 'grid', 'clothing', 'food'];
const SRCS = ['uncleared', 'seized', 'abandoned'];
const DUTIES = ['incl', 'buyer'];
const DEFAULTS = {
  ...Object.fromEntries(Object.entries(R.DIRECTIVE).map(([k, v]) => [k, v[0]])), specialPayDays: '1', tieHours: '24',
  // Islamic holidays follow the moon: tentative dates, to be confirmed every year by an administrator
  holidays: '2027-03-10 Eid al-Fitr (tentative)\n2027-05-17 Eid al-Adha (tentative)\n2027-08-15 Mawlid (tentative)',
  rentPerDay: '0', antiSnipeMinutes: '2',
  payInstructions: 'Pay the full balance to the branch bank account shown on the lot, then enter the receipt number on the lot page. Bring the receipt and your ID to the branch to collect the goods.',
  brandName: 'Chereta', supportPhone: '', supportEmail: '', supportAddress: '',
};

class HttpError extends Error {
  constructor(status, code, extra) { super(code); this.status = status; this.code = code; this.extra = extra || {}; }
}
const fail = (status, code, extra) => { throw new HttpError(status, code, extra); };
const isUnique = (e) => e && e.code === '23505';

function createApp(opts = {}) {
  const publicDir = path.resolve(opts.publicDir || process.env.PUBLIC_DIR || path.join(__dirname, '..', 'client', 'dist'));
  const secureCookie = opts.secureCookie ?? process.env.COOKIE_SECURE === '1';
  const log = opts.log || ((...a) => console.log(...a));
  const db = opts.db || createDb({ connectionString: opts.databaseUrl });
  let clock = opts.now || (() => Date.now());
  const now = () => clock();

  const audit = (actor, action, target, detail, d) => (d || db).run('INSERT INTO audit(ts,actor_id,actor,action,target,detail) VALUES(?,?,?,?,?,?)', now(), actor ? actor.id : null, actor ? actor.username : 'system', action, target == null ? null : String(target), detail == null ? null : String(detail).slice(0, 300));

  /* ---------- settings ---------- */
  const num = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  async function settings(d) {
    const o = {}; for (const r of await (d || db).all('SELECT key,value FROM settings')) o[r.key] = r.value;
    for (const [k, v] of Object.entries(DEFAULTS)) if (o[k] === undefined) o[k] = v;
    return o;
  }
  async function init() {
    await db.migrate();
    for (const [k, v] of Object.entries(DEFAULTS)) await db.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING', k, v);
    // Art. 17: sales already announced keep the bid security they were announced with
    await db.run("UPDATE lots SET sec_pct=(SELECT CAST(value AS INTEGER) FROM settings WHERE key='depositPercent') WHERE sec_pct IS NULL");
    await db.run("UPDATE orders SET lapse_at=pickup_by WHERE status='paid' AND lapse_at IS NULL");
  }
  const holidays = async (d) => R.parseHolidays((await settings(d)).holidays);

  /* ---------- passwords and sessions ---------- */
  const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => e ? rej(e) : res(k)));
  async function hashPw(pw) { const salt = crypto.randomBytes(16); const k = await scrypt(pw, salt); return 's1$' + salt.toString('base64') + '$' + k.toString('base64'); }
  const DUMMY = 's1$' + Buffer.alloc(16).toString('base64') + '$' + Buffer.alloc(64).toString('base64');
  async function checkPw(pw, stored) {
    const [v, s, h] = String(stored).split('$'); if (v !== 's1') return false;
    const k = await scrypt(pw, Buffer.from(s, 'base64')); const want = Buffer.from(h, 'base64');
    return k.length === want.length && crypto.timingSafeEqual(k, want);
  }
  const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
  const sessionHours = (role) => role === 'bidder' ? 24 * 14 : 12;
  async function newSession(user) {
    const token = crypto.randomBytes(32).toString('base64url');
    await db.run('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)', sha(token), user.id, now() + sessionHours(user.role) * 3600000);
    return token;
  }
  function genPassword() {
    const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
    for (const b of crypto.randomBytes(10)) s += a[b % a.length];
    return s;
  }
  const okPassword = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 100;

  /* ---------- rate limiting (per process) ---------- */
  const hits = new Map();
  function limit(key, max, windowMs) {
    const t = now(); let h = hits.get(key);
    if (!h || h.reset < t) { h = { n: 0, reset: t + windowMs }; hits.set(key, h); }
    h.n++; if (h.n > max) fail(429, 'too_many', { retryAfter: Math.ceil((h.reset - t) / 1000) });
  }
  const sweeper = setInterval(() => { const t = now(); for (const [k, h] of hits) if (h.reset < t) hits.delete(k); }, 60000); sweeper.unref();

  /* ---------- validation ---------- */
  const str = (v, min, max, code) => { if (typeof v !== 'string') fail(400, code || 'bad_input'); const s = v.trim(); if (s.length < min || s.length > max) fail(400, code || 'bad_input'); return s; };
  const int = (v, min, max, code) => { const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v; if (!Number.isInteger(n) || n < min || n > max) fail(400, code || 'bad_input'); return n; };
  const normPhone = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('251')) d = d.slice(3); if (d.startsWith('0')) d = d.slice(1); return /^[79]\d{8}$/.test(d) ? d : null; };
  const userName = (v) => { const s = str(v, 3, 30, 'bad_username').toLowerCase(); if (!/^[a-z0-9._-]+$/.test(s) || !/[a-z]/.test(s)) fail(400, 'bad_username'); return s; };
  function decodeImage(url, maxBytes) {
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(url || ''); if (!m) fail(400, 'bad_photo');
    const buf = Buffer.from(m[2], 'base64'); if (buf.length < 100 || buf.length > maxBytes) fail(400, 'photo_big');
    const ok = (m[1] === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (m[1] === 'png' && buf.slice(0, 4).toString('hex') === '89504e47') || (m[1] === 'webp' && buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP');
    if (!ok) fail(400, 'bad_photo');
    return { mime: 'image/' + m[1], buf };
  }
  const decodePhoto = (u) => decodeImage(u, 300000);
  const decodeLogo = (u) => decodeImage(u, 200000);

  /* ---------- auction logic ---------- */
  const secNeed = (lot, s) => (lot.special ? 0 : Math.ceil(lot.initial * num(lot.sec_pct == null ? s.depositPercent : lot.sec_pct, 30) / 100));
  const reqFor = (lot, s) => ({ security: secNeed(lot, s), ...R.requirements(lot, num(s.noLicenceMax, 100000)) });
  const banned = (u) => u.ban_until > now();

  // Art. 12(2) and 6(6)(9): the security goes to the state; twice at the SAME branch in one budget year = one year out of every branch
  async function forfeit(d, o, lot, why) {
    const e = await d.get('SELECT * FROM entries WHERE lot_id=? AND user_id=?', lot.id, o.buyer_id);
    if (!e || !e.amount) return; // no bid security was held, so nothing is forfeited and it does not count
    await d.run("UPDATE entries SET status='forfeited',note=? WHERE id=?", why, e.id);
    const fy = R.budgetYear(now());
    await d.run('INSERT INTO forfeits(user_id,org_id,lot_id,forfeited_at,fy) VALUES(?,?,?,?,?)', o.buyer_id, o.org_id, lot.id, now(), fy);
    if ((await d.get('SELECT COUNT(*) n FROM forfeits WHERE user_id=? AND org_id=? AND fy=?', o.buyer_id, o.org_id, fy)).n >= 2) {
      await d.run('UPDATE users SET ban_until=? WHERE id=?', now() + 365 * DAY, o.buyer_id);
      await audit(null, 'user.ban', String(o.buyer_id), 'two forfeits at one branch in one budget year', d);
    }
  }
  // The sale is over: held securities go back, and registrations nobody checked are closed instead of staying "waiting" for ever.
  async function settleEntries(d, lotId, why, except = 0) {
    await d.run("UPDATE entries SET status='refund_due' WHERE lot_id=? AND status IN ('approved','pending') AND amount>0 AND user_id<>?", lotId, except);
    await d.run("UPDATE entries SET status='rejected',note=? WHERE lot_id=? AND status='pending' AND amount=0", why, lotId);
  }
  const UNCHECKED = 'The sale closed before the branch checked this registration';
  // The sale fell through: the goods go back to the warehouse and can be put on sale again.
  async function backToStock(d, lot, why, resale, actor) {
    await d.run("UPDATE lots SET status='unsold',note=?,resale=?,closed_at=COALESCE(closed_at,?) WHERE seq=?", why, resale, now(), lot.seq);
    await wh.setGoods(d, lot.goods_id, actor, 'stored', 'back', { ref: lot.id, note: why });
  }
  // Art. 12(2) goods go back on sale. Only an auction WITHOUT a starting price passes to the second highest bidder, Art. 12(3).
  async function winnerFailed(d, o, lot, finalStatus, why) {
    const nxt = !lot.no_reserve ? null : await d.get("SELECT b.user_id, MAX(b.amount) amount FROM bids b JOIN entries e ON e.lot_id=b.lot_id AND e.user_id=b.user_id JOIN users u ON u.id=b.user_id WHERE b.lot_id=? AND b.user_id<>? AND u.ban_until<=? AND u.status='active' AND e.status IN ('approved','refund_due') GROUP BY b.user_id HAVING MAX(b.amount)<=? ORDER BY MAX(b.amount) DESC LIMIT 1", lot.id, o.buyer_id, now(), o.amount);
    if (nxt && !/second highest/.test(o.note || '')) {
      const s = await settings(d), fee = Math.round(nxt.amount * num(s.buyerFeePercent, 0) / 100);
      await d.run("UPDATE orders SET buyer_id=?,amount=?,fee=?,deposit=0,total=?,status='awaiting_approval',due_at=0,extended=0,ext_status='',ext_reason='',pay_ref='',paid_at=NULL,note=? WHERE id=?", nxt.user_id, nxt.amount, fee, nxt.amount + fee, why + '. Offered to the second highest bidder.', o.id);
      await d.run('UPDATE lots SET winner_id=?,final_price=?,price=?,approved_at=NULL WHERE seq=?', nxt.user_id, nxt.amount, nxt.amount, lot.seq);
      await audit(null, 'order.offer_next', lot.id, 'to user ' + nxt.user_id, d);
    } else {
      await d.run('UPDATE orders SET status=?,note=? WHERE id=?', finalStatus, why, o.id);
      await backToStock(d, lot, why, 'default');
    }
  }
  // Locks the lot first and then its order (same order everywhere, so concurrent requests cannot deadlock).
  async function lockOrder(d, id) {
    const o0 = await d.get('SELECT lot_id FROM orders WHERE id=?', id); if (!o0) fail(404, 'not_found');
    const lot = await d.get('SELECT * FROM lots WHERE id=? FOR UPDATE', o0.lot_id);
    const o = await d.get('SELECT * FROM orders WHERE id=? FOR UPDATE', id); if (!o) fail(404, 'not_found');
    return { o, lot };
  }

  let closing = null;
  function closeDue() { if (!closing) closing = closeDueRun().finally(() => { closing = null; }); return closing; }
  async function closeDueRun() {
    const s = await settings(), t0 = now();
    const due = await db.all("SELECT seq FROM lots WHERE status='open' AND end_at<=?", t0);
    let changed = 0;
    // each sale is closed on its own: a problem with one is logged and never stops the others or the site
    const safely = async (what, fn) => { try { await fn(); } catch (e) { log('closing error', what, e && e.stack || e); } };
    for (const { seq } of due) {
      await safely('lot ' + seq, () => db.tx(async (d) => {
        const cur = await d.get('SELECT * FROM lots WHERE seq=? FOR UPDATE', seq);
        if (!cur || cur.status !== 'open' || cur.end_at > t0) return;
        changed++;
        const order = cur.mode === 'live' ? 'amount DESC, id ASC' : 'amount DESC, created_at ASC, id ASC';
        const win = await d.get('SELECT user_id,amount FROM bids WHERE lot_id=? ORDER BY ' + order + ' LIMIT 1', cur.id);
        const n = (await d.get('SELECT COUNT(DISTINCT user_id) n FROM bids WHERE lot_id=?', cur.id)).n;
        if (win && (cur.mode === 'live' || cur.special) && n < num(s.minBidders, 2)) { // Art. 9(1), 10(2); a sealed tender has no such rule
          await backToStock(d, cur, 'Fewer than ' + num(s.minBidders, 2) + ' bidders', 'failed');
          await settleEntries(d, cur.id, UNCHECKED);
          await audit(null, 'lot.unsold', cur.id, 'too few bidders', d); return;
        }
        if (win && cur.mode === 'sealed' && !cur.tie_users) {
          const tied = await d.all('SELECT user_id FROM bids WHERE lot_id=? AND amount=?', cur.id, win.amount);
          if (tied.length > 1) {
            await d.run('UPDATE lots SET end_at=?,price=?,tie_users=? WHERE seq=?', t0 + num(s.tieHours, 24) * 3600000, win.amount, JSON.stringify(tied.map((x) => x.user_id)), cur.seq);
            await audit(null, 'lot.tie', cur.id, tied.length + ' equal bids', d); return;
          }
        }
        if (win) {
          const fee = Math.round(win.amount * num(s.buyerFeePercent, 0) / 100), e = await d.get('SELECT * FROM entries WHERE lot_id=? AND user_id=?', cur.id, win.user_id);
          await d.run("UPDATE lots SET status='sold',closed_at=?,winner_id=?,final_price=?,price=? WHERE seq=?", t0, win.user_id, win.amount, win.amount, cur.seq);
          if (e) await d.run("UPDATE entries SET status='applied' WHERE id=?", e.id);
          await settleEntries(d, cur.id, UNCHECKED, win.user_id);
          await d.run("INSERT INTO orders(lot_id,buyer_id,org_id,amount,fee,deposit,total,status,due_at,created_at) VALUES(?,?,?,?,?,?,?,'awaiting_approval',0,?)", cur.id, win.user_id, cur.org_id, win.amount, fee, e ? e.amount : 0, win.amount + fee, t0);
          await audit(null, 'lot.sold', cur.id, 'amount ' + win.amount, d);
        } else {
          await settleEntries(d, cur.id, UNCHECKED);
          await backToStock(d, cur, 'No bids', 'failed');
          await audit(null, 'lot.unsold', cur.id, null, d);
        }
      }));
    }
    for (const { id } of await db.all("SELECT id FROM orders WHERE status='awaiting_payment' AND due_at<=? AND pay_ref=''", t0)) { // a buyer who reported a payment in time waits for the branch
      await safely('order ' + id, () => db.tx(async (d) => {
        const { o, lot } = await lockOrder(d, id); if (o.status !== 'awaiting_payment' || o.due_at > t0 || o.pay_ref) return;
        await forfeit(d, o, lot, 'Did not pay in time'); await winnerFailed(d, o, lot, 'defaulted', 'Winner did not pay in time'); await audit(null, 'order.defaulted', lot.id, null, d); changed++;
      }));
    }
    await safely('transfers', async () => { changed += await wh.expireTransfers(); });
    if (changed) notify();
    return changed;
  }

  async function placeBid(user, lotId, amount) {
    if (user.role !== 'bidder') fail(403, 'bidders_only');
    if (banned(user)) fail(403, 'banned', { until: user.ban_until });
    const s = await settings();
    return db.tx(async (d) => {
      const lot = await d.get('SELECT l.*, u.status AS org_status FROM lots l JOIN users u ON u.id=l.org_id WHERE l.id=? FOR UPDATE OF l', lotId);
      if (!lot || lot.org_status !== 'active') fail(404, 'not_found');
      if (lot.status !== 'open' || lot.end_at <= now()) fail(409, 'closed');
      const en = await d.get('SELECT status FROM entries WHERE lot_id=? AND user_id=?', lot.id, user.id);
      if (!en || en.status !== 'approved') fail(402, 'entry_required', { entry: en ? en.status : 'none' });
      if (lot.tie_users && !JSON.parse(lot.tie_users).includes(user.id)) fail(403, 'not_in_tie');
      if (!Number.isInteger(amount) || amount <= 0 || amount > 1e12) fail(400, 'bad_amount');
      const t = now();
      if (lot.mode === 'live') {
        const min = lot.bidders === 0 ? Math.max(lot.initial, lot.no_reserve ? lot.step : 0) : lot.price + lot.step;
        if (amount < min) fail(409, 'low_bid', { min });
        if (lot.last_bidder === user.id) fail(409, 'leading');
        await d.run('INSERT INTO bids(lot_id,user_id,amount,created_at) VALUES(?,?,?,?)', lot.id, user.id, amount, t);
        const snipe = num(s.antiSnipeMinutes, 2) * 60000; let end = lot.end_at; if (snipe > 0 && end - t < snipe) end = t + snipe;
        const n = (await d.get('SELECT COUNT(DISTINCT user_id) n FROM bids WHERE lot_id=?', lot.id)).n;
        await d.run('UPDATE lots SET price=?,last_bidder=?,bidders=?,end_at=? WHERE seq=?', amount, user.id, n, end, lot.seq);
        return { price: amount, leader: 'you', end };
      }
      const floor = lot.tie_users ? lot.price : lot.initial; // Art. 7(6): not less than the first offer
      if (amount < floor) fail(409, 'low_bid', { min: floor });
      const mine = await d.get('SELECT id,ref FROM bids WHERE lot_id=? AND user_id=?', lot.id, user.id);
      let ref;
      if (mine) { ref = mine.ref; await d.run('UPDATE bids SET amount=?,created_at=? WHERE id=?', amount, t, mine.id); }
      else { ref = 'CH-' + String(100000 + crypto.randomInt(900000)); await d.run('INSERT INTO bids(lot_id,user_id,amount,ref,created_at) VALUES(?,?,?,?,?)', lot.id, user.id, amount, ref, t); }
      await d.run('UPDATE lots SET bidders=(SELECT COUNT(DISTINCT user_id) FROM bids WHERE lot_id=?) WHERE seq=?', lot.id, lot.seq);
      return { ref, amount };
    });
  }

  const mask = (uid, lotId) => String(1000 + (parseInt(sha(uid + ':' + lotId).slice(0, 6), 16) % 9000));
  function pubLot(l, meId, myBids, hist, s, hol) {
    const live = l.mode === 'live', o = {
      id: l.id, orgId: l.org_id, title: l.title, desc: l.descr, cat: l.cat, mode: l.mode, initial: l.initial, step: l.step, bidders: l.bidders, end: l.end_at,
      src: l.src, ref: l.ref, duty: l.duty, photos: l.photos, status: l.status, price: live ? l.price : l.initial,
      special: !!l.special, repeat: !!l.repeat, view: l.view_info || '', security: secNeed(l, s), tie: !!l.tie_users, tieMine: !!(meId && l.tie_users && JSON.parse(l.tie_users).includes(meId)),
      noReserve: !!l.no_reserve, round: l.round, secPct: l.special ? 0 : num(l.sec_pct, num(s.depositPercent, 30)), created: l.created_at, openPlace: l.open_place, media: l.media, specialReason: l.special_reason,
      code: l.g_no || '', qty: l.g_qty || 0, unit: l.g_unit || '', condition: l.g_condition || '', spec: l.g_spec ? JSON.parse(l.g_spec) : {}, need: reqFor(l, s), approvedAt: l.approved_at || 0,
    };
    if (live) {
      o.hist = (hist.get(l.id) || []).map((b) => ({ who: 'Bidder ••' + mask(b.user_id, l.id), amt: b.amount, mine: b.user_id === meId }));
      o.leader = meId && l.last_bidder === meId ? 'you' : 'other';
    }
    if (l.status !== 'open') {
      const base = l.approved_at || (l.status === 'sold' ? 0 : l.closed_at); // Art. 7(12): three working days from the winner notice
      o.complainUntil = base ? R.deadline(base, num(s.complaintDays, 3), hol) : 0;
      if (l.results) o.results = l.results;
      if (l.status === 'sold' && l.approved_at) o.winner = l.winner_name;   // Art. 7(8): the winner notice is public
    }
    if (l.status === 'sold') { o.finalPrice = l.final_price; o.youWon = !!meId && l.winner_id === meId; }
    const mb = myBids && myBids.get(l.id); if (mb) o.myBid = mb;
    if ((l.status === 'unsold' || l.status === 'cancelled') && l.note) o.note = l.note;
    return o;
  }
  const entryOut = (e) => ({ id: e.id, lotId: e.lot_id, title: e.title, bidder: e.bidder_name, phone: e.bidder_phone, tin: e.tin, license: e.license, docRef: e.doc_ref, cpoNo: e.cpo_no, cpoBank: e.cpo_bank, amount: e.amount, status: e.status, note: e.note, at: e.created_at, refundRef: e.refund_ref, branch: e.org_name, licenseUntil: e.license_until, adult: !!e.citizen18, cat: e.lot_cat, lotStatus: e.lot_status });
  const ENTRY_SQL = 'SELECT e.*, l.title, l.status lot_status, l.cat lot_cat, u.license_until, u.citizen18, l.org_id, (SELECT name FROM users WHERE id=l.org_id) org_name, u.name bidder_name, u.phone bidder_phone, u.tin, u.license FROM entries e JOIN lots l ON l.id=e.lot_id JOIN users u ON u.id=e.user_id';
  const cmpOut = (c) => ({ id: c.id, lotId: c.lot_id, title: c.title, by: c.by_name, body: c.body, at: c.created_at, status: c.status, reply: c.reply, repliedAt: c.replied_at });
  const CMP_SQL = 'SELECT c.*, l.title, (SELECT name FROM users WHERE id=c.user_id) by_name FROM complaints c JOIN lots l ON l.id=c.lot_id';
  const orgOut = (r) => ({ id: r.id, name: r.name, kind: r.kind || 'branch', logo: r.logo, bank: r.bank_name, account: r.bank_account, holder: r.bank_holder, cpo: r.cpo_payee, address: r.office_address, phone: r.office_phone, view: r.view_info });
  const orderOut = (o, s) => {
    const rent = o.status === 'paid' && o.pickup_by && now() > o.pickup_by ? Math.ceil((now() - o.pickup_by) / DAY) * num(s.rentPerDay, 0) : 0; // Art. 12(4)
    return { id: o.id, lotId: o.lot_id, title: o.title, amount: o.amount, fee: o.fee, deposit: o.deposit, total: o.total, balance: Math.max(0, o.total - o.deposit), status: o.status, dueAt: o.due_at, createdAt: o.created_at, paidAt: o.paid_at, pickupBy: o.pickup_by || 0, lapseAt: o.lapse_at || 0, extended: !!o.extended, extStatus: o.ext_status, extReason: o.ext_reason, payRef: o.pay_ref, paySentAt: o.pay_sent_at || 0, note: o.note || '', rent, rentPaid: o.rent_paid, collectedAt: o.collected_at || 0, receiver: o.receiver, plate: o.plate, branch: o.org_name, buyer: o.buyer_name, buyerPhone: o.buyer_phone };
  };
  // Art. 12(8)-(9): what is left of the price of ABANDONED goods belongs to the owner, who has six months to ask
  const surplusOut = (o) => (o.src === 'seized' || !['paid', 'collected'].includes(o.status) ? null : { duties: o.sur_duties, costs: o.sur_costs, left: o.surplus, status: o.sur_status, by: o.sur_by || 0, ref: o.sur_ref });
  async function stateFor(user) {
    await closeDue();
    const meId = user ? user.id : null, s = await settings(), hol = R.parseHolidays(s.holidays);
    const LG = 'SELECT l.*, g.no g_no, g.qty g_qty, g.unit g_unit, g.condition g_condition, g.spec g_spec, (SELECT name FROM users WHERE id=l.winner_id) winner_name FROM lots l JOIN users u ON u.id=l.org_id LEFT JOIN goods g ON g.id=l.goods_id';
    const [orgRows, myBidRows, lotRows, posts, siteLogo] = await Promise.all([
      db.all("SELECT u.*,COALESCE((SELECT updated FROM logos WHERE owner=CAST(u.id AS TEXT)),0) logo FROM users u WHERE u.role='branch' AND u.parent_id IS NULL AND u.status='active' ORDER BY u.kind, u.name"),
      meId ? db.all('SELECT lot_id, MAX(amount) amount, MAX(ref) ref FROM bids WHERE user_id=? GROUP BY lot_id', meId) : [],
      db.all(LG + " WHERE u.status='active' AND ((l.status!='cancelled' AND (l.status='open' OR l.closed_at>?)) OR l.id IN (SELECT lot_id FROM entries WHERE user_id=?)) ORDER BY l.end_at", now() - 14 * DAY, meId || 0),
      db.all('SELECT id,kind,title,body,org_id,ref,closes_at,created_at FROM posts ORDER BY created_at DESC LIMIT 30'),
      db.get("SELECT updated FROM logos WHERE owner='site'"),
    ]);
    const myBids = new Map(); for (const b of myBidRows) myBids.set(b.lot_id, { amt: b.amount, ref: b.ref || '' });
    const liveIds = lotRows.filter((l) => l.mode === 'live').map((l) => l.id), hist = new Map();
    if (liveIds.length) for (const b of await db.all('SELECT lot_id,user_id,amount FROM (SELECT lot_id,user_id,amount,id, ROW_NUMBER() OVER (PARTITION BY lot_id ORDER BY id DESC) rn FROM bids WHERE lot_id = ANY(?)) t WHERE rn<=6 ORDER BY lot_id, id DESC', liveIds)) { if (!hist.has(b.lot_id)) hist.set(b.lot_id, []); hist.get(b.lot_id).push(b); }
    // Art. 7(4): once a sealed tender is opened, every offer is announced to the bidders who took part
    const part = user && user.role === 'bidder' ? new Set((await db.all('SELECT lot_id FROM entries WHERE user_id=?', meId)).map((e) => e.lot_id)) : null;
    const opened = part ? lotRows.filter((l) => l.status !== 'open' && l.status !== 'cancelled' && part.has(l.id)) : [];
    if (opened.length) {
      const by = new Map(opened.map((l) => [l.id, (l.results = [])]));
      for (const b of await db.all('SELECT b.lot_id, u.name, b.user_id, MAX(b.amount) amount FROM bids b JOIN users u ON u.id=b.user_id WHERE b.lot_id = ANY(?) GROUP BY b.lot_id, u.name, b.user_id ORDER BY 4 DESC', [...by.keys()])) by.get(b.lot_id).push({ name: b.name, amt: b.amount, mine: b.user_id === meId });
    }
    const out = {
      settings: { docFee: num(s.docFee, 400), depositPercent: num(s.depositPercent, 30), buyerFeePercent: num(s.buyerFeePercent, 0), payInstructions: s.payInstructions, brandName: s.brandName, paymentDays: num(s.paymentDays, 3), extendDays: num(s.extendDays, 7), pickupDays: num(s.pickupDays, 15), complaintDays: num(s.complaintDays, 3), specialMax: num(s.specialMax, 300000), noLicenceMax: num(s.noLicenceMax, 100000), minBidders: num(s.minBidders, 2), noticeFirst: num(s.noticeFirst, 7), noticeRepeat: num(s.noticeRepeat, 5), enforceNotice: s.enforceNotice === '1', rentPerDay: num(s.rentPerDay, 0), logo: (siteLogo || {}).updated || 0, supportPhone: s.supportPhone || '', supportEmail: s.supportEmail || '', supportAddress: s.supportAddress || '' },
      orgs: orgRows.map(orgOut), lots: lotRows.map((l) => pubLot(l, meId, myBids, hist, s, hol)), posts, now: now(), me: null,
    };
    if (user) {
      out.me = { id: user.id, username: user.username, name: user.name, role: user.role, mustChange: !!user.must_change };
      if (user.role !== 'bidder') Object.assign(out.me, { totp: !!user.totp_on, need2fa: s.require2fa === '1' && !user.totp_on });
      if (user.role === 'bidder') {
        Object.assign(out.me, { tin: user.tin, license: user.license, licenseUntil: user.license_until, adult: !!user.citizen18, banUntil: banned(user) ? user.ban_until : 0 });
        const [en, ord, cm] = await Promise.all([
          db.all(ENTRY_SQL + ' WHERE e.user_id=? ORDER BY e.id DESC', user.id),
          db.all('SELECT o.*, l.title, (SELECT name FROM users WHERE id=o.org_id) org_name FROM orders o JOIN lots l ON l.id=o.lot_id WHERE o.buyer_id=? ORDER BY o.created_at DESC', user.id),
          db.all(CMP_SQL + ' WHERE c.user_id=? ORDER BY c.id DESC', user.id),
        ]);
        out.me.entries = en.map(entryOut); out.me.orders = ord.map((o) => orderOut(o, s)); out.me.complaints = cm.map(cmpOut);
      }
      if (user.role === 'branch') {
        const org = await db.get('SELECT * FROM users WHERE id=?', user.org_id);
        Object.assign(out.me, orgOut(Object.assign({ logo: 0 }, org)), { orgId: user.org_id, orgName: org.name, name: user.name, duty: user.duty });
        const [ord, en, cm] = await Promise.all([
          db.all('SELECT o.*, l.title, l.src, (SELECT name FROM users WHERE id=o.buyer_id) buyer_name, (SELECT phone FROM users WHERE id=o.buyer_id) buyer_phone FROM orders o JOIN lots l ON l.id=o.lot_id WHERE o.org_id=? ORDER BY o.created_at DESC', user.org_id),
          db.all(ENTRY_SQL + " WHERE l.org_id=? AND (e.status IN ('pending','refund_due') OR (e.status='approved' AND l.status='open')) ORDER BY e.id DESC", user.org_id),
          db.all(CMP_SQL + ' WHERE l.org_id=? ORDER BY c.id DESC LIMIT 100', user.org_id),
        ]);
        out.me.orders = ord.map((o) => Object.assign(orderOut(o, s), { surplus: surplusOut(o) })); out.me.entries = en.map(entryOut); out.me.complaints = cm.map(cmpOut);
      }
    }
    return out;
  }

  /* ---------- realtime (server-sent events) ---------- */
  const clients = new Set(); let pending = null;
  function notify() { if (pending) return; pending = setTimeout(() => { pending = null; for (const r of clients) r.write('data: changed\n\n'); }, 80); }

  /* ---------- request helpers ---------- */
  function readBody(req) {
    return new Promise((res, rej) => {
      const chunks = []; let n = 0;
      req.on('data', (c) => { n += c.length; if (n > 3 * 1024 * 1024) { rej(new HttpError(413, 'too_large')); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { if (!n) return res({}); try { const v = JSON.parse(Buffer.concat(chunks).toString('utf8')); res(v && typeof v === 'object' ? v : {}); } catch (e) { rej(new HttpError(400, 'bad_json')); } });
      req.on('error', rej);
    });
  }
  const parseCookies = (h) => { const o = {}; for (const p of String(h || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); } return o; };
  async function authUser(req) {
    const tok = parseCookies(req.headers.cookie).cs; if (!tok) return null;
    const r = await db.get('SELECT u.*, s.expires_at, p.status org_status, COALESCE(p.kind,u.kind) org_kind FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN users p ON p.id=u.parent_id WHERE s.token_hash=?', sha(tok));
    if (!r || r.expires_at < now() || r.status !== 'active' || (r.parent_id && r.org_status !== 'active')) return null;
    r.org_id = r.parent_id || r.id; if (!r.parent_id) r.duty = 'manager'; // the branch account itself is the manager
    return r;
  }
  // X-Forwarded-For can be typed by anyone, so it is used only behind our own HTTPS proxy, and only the part that proxy added
  const behindProxy = opts.trustProxy ?? (process.env.TRUST_PROXY ? process.env.TRUST_PROXY === '1' : secureCookie);
  const ip = (req) => (behindProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || '';
  const cookieHeader = (token, maxAgeS) => `cs=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeS}${secureCookie ? '; Secure' : ''}`;
  function send(res, status, obj, headers) {
    const body = JSON.stringify(obj);
    res.writeHead(status, Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers || {}));
    res.end(body);
  }
  const TWO_FA_OK = /^\/api\/(state|logout|password|health|2fa\/[a-z]+|logo\/[^/]+)$/;
  const need = (user, ...roles) => { if (!user) fail(401, 'auth_required'); if (roles.length && !roles.includes(user.role)) fail(403, 'forbidden'); return user; };
  // Branch staff duties: manager (everything), sales (lots, bidders, payments, complaints), store (warehouse). Admins pass.
  const needDuty = (user, ...d) => { need(user, 'branch', 'admin'); if (user.role === 'branch' && user.duty !== 'manager' && !d.includes(user.duty)) fail(403, 'manager_only'); return user; };
  const adm = (user) => need(user, 'admin');
  const userRow = (u) => ({ id: u.id, username: u.username, name: u.name, phone: u.phone, role: u.role, status: u.status, kind: u.kind || 'branch', logo: u.logo || 0, createdAt: u.created_at, lastLogin: u.last_login, duty: u.duty, bank: u.bank_name, account: u.bank_account, holder: u.bank_holder, cpo: u.cpo_payee, address: u.office_address, officePhone: u.office_phone, view: u.view_info, tin: u.tin, license: u.license, banUntil: u.ban_until > now() ? u.ban_until : 0 });

  /* ---------- API ---------- */
  const routes = [];
  const route = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '([^/]+)') + '$'), fn });
  const ok = (res) => send(res, 200, { ok: true });
  const wh = warehouse({ db, route, send, fail, str, int, now, audit, notify, need, needDuty, settings, holidays });

  route('GET', '/api/health', async ({ res }) => { await db.get('SELECT 1 AS ok'); send(res, 200, { ok: true }); });
  route('POST', '/api/login', async ({ body, req, res }) => {
    const id = str(body.identifier, 1, 60, 'bad_login'), pw = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
    limit('ip:' + ip(req), 40, 15 * 60000); limit('id:' + id.toLowerCase(), 8, 15 * 60000);
    const phone = normPhone(id);
    const u = (await db.get('SELECT * FROM users WHERE lower(username)=lower(?)', id)) || (phone ? await db.get("SELECT * FROM users WHERE username=? AND role='bidder'", phone) : null);
    const good = await checkPw(pw, u ? u.pass : DUMMY);
    if (!u || !good) fail(401, 'bad_login');
    if (u.status !== 'active' || (u.parent_id && (await db.get('SELECT status FROM users WHERE id=?', u.parent_id)).status !== 'active')) fail(403, 'suspended');
    if (u.totp_on) { // staff with two-step sign-in: the password alone is never enough
      if (!body.code) fail(401, 'need_code');
      limit('otp:' + u.id, 8, 15 * 60000);
      const step = TOTP.verify(u.totp_secret, body.code, now(), Number(u.totp_last));
      if (!step) { await audit(u, 'login.badcode', u.username); fail(401, 'bad_code'); }
      await db.run('UPDATE users SET totp_last=? WHERE id=?', step, u.id);
    }
    hits.delete('id:' + id.toLowerCase()); // only failed attempts count toward the lock
    await db.run('UPDATE users SET last_login=? WHERE id=?', now(), u.id);
    const token = await newSession(u);
    await audit(u, 'login', u.username);
    send(res, 200, { user: { id: u.id, username: u.username, name: u.name, role: u.role, mustChange: !!u.must_change } }, { 'Set-Cookie': cookieHeader(token, sessionHours(u.role) * 3600) });
  });
  route('POST', '/api/logout', async ({ req, res }) => {
    const tok = parseCookies(req.headers.cookie).cs; if (tok) await db.run('DELETE FROM sessions WHERE token_hash=?', sha(tok));
    send(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader('', 0) });
  });
  route('POST', '/api/register', async ({ body, req, res }) => {
    limit('reg:' + ip(req), 15, 3600000);
    const name = str(body.name, 2, 60, 'bad_name'), phone = normPhone(body.phone); if (!phone) fail(400, 'bad_phone');
    if (!okPassword(body.password)) fail(400, 'bad_password');
    const h = await hashPw(body.password);
    let u;
    try { u = (await db.run("INSERT INTO users(username,name,phone,role,pass,created_at) VALUES(?,?,?,'bidder',?,?) RETURNING *", phone, name, phone, h, now())).rows[0]; }
    catch (e) { if (isUnique(e)) fail(409, 'phone_taken'); throw e; }
    const token = await newSession(u);
    await audit(u, 'register', u.username);
    send(res, 200, { user: { id: u.id, username: u.username, name: u.name, role: 'bidder' } }, { 'Set-Cookie': cookieHeader(token, sessionHours('bidder') * 3600) });
  });
  route('POST', '/api/password', async ({ user, body, req, res }) => {
    need(user); if (!okPassword(body.next)) fail(400, 'bad_password');
    if (!(await checkPw(String(body.current || ''), user.pass))) fail(403, 'bad_login');
    const h = await hashPw(body.next); await db.run('UPDATE users SET pass=?,must_change=0 WHERE id=?', h, user.id);
    await db.run('DELETE FROM sessions WHERE user_id=? AND token_hash!=?', user.id, sha(parseCookies(req.headers.cookie).cs));
    await audit(user, 'password.change', user.username); ok(res);
  });
  // Two-step sign-in (authenticator app) for administrators and branch staff.
  const staff = (user) => { need(user); if (user.role === 'bidder') fail(403, 'forbidden'); return user; };
  route('POST', '/api/2fa/setup', async ({ user, body, res }) => {
    staff(user); if (user.totp_on) fail(409, 'bad_state');
    if (!(await checkPw(String(body.password || ''), user.pass))) fail(403, 'bad_login');
    const secret = TOTP.newSecret(); await db.run('UPDATE users SET totp_secret=?,totp_last=0 WHERE id=?', secret, user.id);
    send(res, 200, { secret, uri: TOTP.uri(secret, user.username, (await settings()).brandName || 'Chereta') });
  });
  route('POST', '/api/2fa/enable', async ({ user, body, res }) => {
    staff(user); if (user.totp_on || !user.totp_secret) fail(409, 'bad_state'); limit('otp:' + user.id, 8, 15 * 60000);
    const step = TOTP.verify(user.totp_secret, body.code, now(), 0); if (!step) fail(400, 'bad_code');
    await db.run('UPDATE users SET totp_on=1,totp_last=? WHERE id=?', step, user.id); await audit(user, '2fa.enable', user.username); ok(res);
  });
  route('POST', '/api/2fa/disable', async ({ user, body, res }) => {
    staff(user); if (!user.totp_on) fail(409, 'bad_state'); if ((await settings()).require2fa === '1') fail(403, 'need_2fa');
    limit('otp:' + user.id, 8, 15 * 60000);
    if (!(await checkPw(String(body.password || ''), user.pass))) fail(403, 'bad_login');
    if (!TOTP.verify(user.totp_secret, body.code, now(), Number(user.totp_last))) fail(400, 'bad_code');
    await db.run("UPDATE users SET totp_on=0,totp_secret='',totp_last=0 WHERE id=?", user.id); await audit(user, '2fa.disable', user.username); ok(res);
  });
  const reset2fa = async (actor, u) => { await db.run("UPDATE users SET totp_on=0,totp_secret='',totp_last=0 WHERE id=?", u.id); await db.run('DELETE FROM sessions WHERE user_id=?', u.id); await audit(actor, '2fa.reset', u.username); };
  // "Download my data": everything the platform holds about the signed-in person.
  route('GET', '/api/me/export', async ({ user, res }) => {
    need(user);
    const profile = { username: user.username, name: user.name, phone: user.phone, role: user.role, tin: user.tin, license: user.license, licenseUntil: user.license_until, createdAt: user.created_at, lastLogin: user.last_login };
    const [bids, entries, orders, complaints] = await Promise.all([
      db.all('SELECT lot_id AS "lotId", amount, ref, created_at AS "createdAt" FROM bids WHERE user_id=? ORDER BY id', user.id),
      db.all('SELECT lot_id AS "lotId", doc_ref AS "documentReceipt", cpo_no AS "cpoNumber", cpo_bank AS "cpoBank", amount, status, created_at AS "createdAt" FROM entries WHERE user_id=? ORDER BY id', user.id),
      db.all('SELECT lot_id AS "lotId", amount, status FROM orders WHERE buyer_id=? ORDER BY id', user.id),
      db.all('SELECT lot_id AS "lotId", body, reply, created_at AS "createdAt" FROM complaints WHERE user_id=? ORDER BY id', user.id),
    ]);
    const out = Buffer.from(JSON.stringify({ exportedAt: now(), profile, bids, entries, orders, complaints }, null, 2));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="my-data.json"', 'Cache-Control': 'no-store' }); res.end(out);
  });
  route('GET', '/api/state', async ({ user, res }) => send(res, 200, await stateFor(user)));

  const setLogo = async (owner, url) => { const d = decodeLogo(url); await db.run('INSERT INTO logos(owner,mime,data,updated) VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET mime=excluded.mime,data=excluded.data,updated=excluded.updated', owner, d.mime, d.buf, now()); };
  route('GET', '/api/logo/:owner', async ({ params, res }) => {
    const p = await db.get('SELECT mime,data FROM logos WHERE owner=?', params[0]); if (!p) fail(404, 'not_found');
    res.writeHead(200, { 'Content-Type': p.mime, 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' }); res.end(p.data);
  });
  route('PUT', '/api/admin/logo/:owner', async ({ user, body, params, res }) => {
    adm(user); const o = params[0];
    if (o !== 'site' && !(/^\d+$/.test(o) && await db.get("SELECT 1 AS x FROM users WHERE id=? AND role='branch'", Number(o)))) fail(404, 'not_found');
    await setLogo(o, body.data); await audit(user, 'logo.set', o); notify(); ok(res);
  });
  route('DELETE', '/api/admin/logo/:owner', async ({ user, params, res }) => {
    adm(user); await db.run('DELETE FROM logos WHERE owner=?', params[0]); await audit(user, 'logo.remove', params[0]); notify(); ok(res);
  });
  route('PUT', '/api/logo', async ({ user, body, res }) => {
    needDuty(user); need(user, 'branch'); await setLogo(String(user.org_id), body.data); await audit(user, 'logo.set', String(user.org_id)); notify(); ok(res);
  });
  route('DELETE', '/api/logo', async ({ user, res }) => {
    needDuty(user); need(user, 'branch'); await db.run('DELETE FROM logos WHERE owner=?', String(user.org_id)); notify(); ok(res);
  });
  route('GET', '/api/photo/:id/:idx', async ({ params, res }) => {
    const idx = Number(params[1]); if (!Number.isInteger(idx)) fail(404, 'not_found');
    const p = await db.get('SELECT p.mime,p.data FROM photos p WHERE p.lot_id=? AND p.idx=?', params[0], idx);
    if (!p) fail(404, 'not_found');
    res.writeHead(200, { 'Content-Type': p.mime, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' }); res.end(p.data);
  });
  route('POST', '/api/lots/:id/bid', async ({ user, body, params, res }) => {
    need(user); limit('bid:' + user.id, 60, 60000);
    const r = await placeBid(user, params[0], body.amount); notify(); send(res, 200, r);
  });

  /* branch */
  route('POST', '/api/lots', async ({ user, body, res }) => {
    needDuty(user, 'sales'); limit('lot:' + user.id, 60, 3600000);
    let org = user.org_id;
    if (user.role === 'admin') org = Number(body.orgId); // an administrator posts a lot on behalf of one of the branches
    org = await db.get("SELECT * FROM users WHERE id=? AND role='branch' AND parent_id IS NULL AND status='active'", org || 0); if (!org) fail(400, 'bad_branch');
    const customs = org.kind !== 'organization', manager = user.role === 'admin' || user.duty === 'manager';
    const st = await settings(), hol = R.parseHolidays(st.holidays), special = body.special ? 1 : 0, media = typeof body.media === 'string' ? body.media.trim().slice(0, 160) : '';
    let view = (typeof body.view === 'string' ? body.view.trim().slice(0, 200) : '') || org.view_info, place = (typeof body.openPlace === 'string' ? body.openPlace.trim().slice(0, 160) : '') || org.office_address || org.name;
    const photos = Array.isArray(body.photos) ? body.photos.slice(0, 3).map(decodePhoto) : [];
    if (body.special && !['perishable', 'livestock', 'costly', 'soe'].includes(body.specialReason)) fail(400, 'need_special_reason'); // Art. 10(1)
    if (special && !manager) fail(403, 'manager_only');                               // Art. 10(4)
    const id = await db.tx(async (d) => {
      // the goods: an item already in the warehouse register, or a new one described here
      let g, gid = Number(body.goodsId) || 0, prev = null;
      if (gid) {
        g = await d.get('SELECT * FROM goods WHERE id=? FOR UPDATE', gid); if (!g || g.org_id !== org.id) fail(404, 'not_found');
        if (g.status !== 'stored') fail(409, 'goods_locked');
        prev = await d.get('SELECT * FROM lots WHERE goods_id=? ORDER BY seq DESC LIMIT 1', gid);
        const n = wh.readGoods(body, g); for (const k of Object.keys(n)) if (String(n[k]) !== String(g[k])) await d.run('UPDATE goods SET ' + k + '=? WHERE id=?', n[k], gid); g = { ...g, ...n };
      } else {
        g = wh.readGoods({ grp: '1400', condition: customs ? undefined : 'used', ...body }); const n = await wh.insertGoods(d, org.id, user, g); gid = n.id;
      }
      view = view || (prev ? prev.view_info : ''); if (customs && !view) fail(400, 'need_view'); // Art. 6(1)(e)
      if (g.hold) fail(409, 'on_hold');                                               // Art. 14(8)
      if (customs && g.src === 'seized' && !g.decision_ref) fail(400, 'need_decision');
      if (g.grp === 'currency' || g.grp === 'heritage' || (g.grp === 'precious' && !g.nbe_ref)) fail(409, 'not_for_sale'); // Art. 4(5)-(8)
      // the price. A failed sale moves to the next round; a winner who did not pay does not (Art. 11, 12(2))
      const round = prev ? prev.round + (prev.resale === 'failed' && !prev.special ? 1 : 0) : 1, repeat = prev ? (prev.status === 'cancelled' ? prev.repeat : 1) : 0;
      const basis = body.basis || (customs ? '' : 'market');
      const pr = customs || basis !== 'market' ? R.startingPrice(basis, round, g) : { price: g.market || fail(400, 'bad_price'), noReserve: false }; if (pr.error) fail(400, pr.error);
      if (basis === 'market' && customs && !manager) fail(403, 'manager_only');         // Art. 11(8)
      if (basis === 'nodata' && !g.decision_ref) fail(400, 'need_decision');
      if (special && pr.noReserve) fail(400, 'special_price'); if (special && pr.price > num(st.specialMax, 300000)) fail(400, 'special_limit', { max: num(st.specialMax, 300000) });
      const mode = pr.liveOnly ? 'live' : body.mode === 'live' ? 'live' : 'sealed', step = mode === 'live' ? int(body.step, 1, 1e10, 'bad_step') : 0;
      const cat = g.grp === '1400' && CATS.includes(body.cat) ? body.cat : R.GROUPS[g.grp];
      // the opening day. Special sales need no minimum notice (Art. 7(10)); everything else does (Art. 6(3))
      const enforce = st.enforceNotice === '1' && !special, need = num(repeat ? st.noticeRepeat : st.noticeFirst, 7), min = R.earliestOpening(now(), need, hol); let end;
      if (body.openAt) {
        end = int(body.openAt, 1, 4e12); if (end < now() + (special ? 2 : 1) * 3600000 || end > now() + 90 * DAY) fail(400, 'bad_open');
        if (enforce && R.dayNo(end) < min) fail(400, 'notice_short', { min: need, first: R.dayStart(min) }); if (enforce && !R.isWorkDay(R.dayNo(end), hol)) fail(400, 'bad_open');
      } else if (enforce) { const days = int(body.days || need, 1, 60, 'bad_input'); if (days < need) fail(400, 'notice_short', { min: need, first: R.dayStart(min) }); end = R.dayStart(R.earliestOpening(now(), days, hol)) + 10 * R.H; }
      else end = now() + int(body.days, 1, 60, 'bad_input') * DAY;
      const seq = (await d.get("SELECT nextval(pg_get_serial_sequence('lots','seq')) n")).n, id = 'CH-' + (4100 + seq), duty = DUTIES.includes(body.duty) ? body.duty : 'incl';
      const row = { seq, id, org_id: org.id, title: g.title, descr: g.descr, cat, mode, initial: pr.price, price: pr.price, step, end_at: end, src: g.src, ref: g.decision_ref, duty, photos: photos.length, created_at: now(), special, repeat, view_info: view, goods_id: gid, prev_id: prev ? prev.id : null, round, no_reserve: pr.noReserve ? 1 : 0, basis, sec_pct: num(st.depositPercent, 30), open_place: place, media, special_reason: special ? body.specialReason : '' };
      await d.run('INSERT INTO lots(' + Object.keys(row).join(',') + ') VALUES(' + Object.keys(row).map(() => '?').join(',') + ')', ...Object.values(row));
      for (const [i, p] of photos.entries()) await d.run('INSERT INTO photos(lot_id,idx,mime,data) VALUES(?,?,?,?)', id, i, p.mime, p.buf);
      if (!photos.length && prev && prev.photos) { await d.run('INSERT INTO photos(lot_id,idx,mime,data) SELECT ?,idx,mime,data FROM photos WHERE lot_id=?', id, prev.id); await d.run('UPDATE lots SET photos=? WHERE id=?', prev.photos, id); }
      await wh.setGoods(d, gid, user, 'listed', 'sale', { ref: id }); await audit(user, 'lot.create', id, g.title + (user.role === 'admin' ? ' (by admin)' : ''), d); return id;
    });
    notify(); send(res, 200, { id });
  });
  route('DELETE', '/api/lots/:id', async ({ user, params, res }) => {
    needDuty(user);
    await db.tx(async (d) => {
      const lot = await d.get('SELECT * FROM lots WHERE id=? FOR UPDATE', params[0]); if (!lot) fail(404, 'not_found');
      if (user.role === 'branch' && lot.org_id !== user.org_id) fail(403, 'forbidden');
      if (lot.status !== 'open' || lot.bidders > 0 || await d.get("SELECT 1 AS x FROM entries WHERE lot_id=? AND status IN ('pending','approved') AND amount>0", lot.id)) fail(409, 'has_bids');
      await d.run('DELETE FROM lots WHERE id=?', lot.id); await wh.setGoods(d, lot.goods_id, user, 'stored', 'back', { ref: lot.id, note: 'notice withdrawn' }); await audit(user, 'lot.delete', lot.id, lot.title, d);
    });
    notify(); ok(res);
  });
  // Art. 5(3), 12(5): the importer completed customs clearance before the goods left the warehouse. The sale is cancelled and everybody gets their money back.
  route('POST', '/api/lots/:id/release', async ({ user, body, params, res }) => {
    needDuty(user); const ref = str(body.ref, 3, 60, 'need_ref');
    await db.tx(async (d) => {
      const lot = await d.get('SELECT * FROM lots WHERE id=? FOR UPDATE', params[0]); if (!lot) fail(404, 'not_found'); if (user.role === 'branch' && lot.org_id !== user.org_id) fail(403, 'forbidden');
      const o = await d.get('SELECT * FROM orders WHERE lot_id=? FOR UPDATE', lot.id);
      if (lot.status !== 'open' && !(lot.status === 'sold' && o && ['awaiting_approval', 'awaiting_payment', 'paid'].includes(o.status))) fail(409, 'bad_state');
      await d.run("UPDATE lots SET status='cancelled',closed_at=COALESCE(closed_at,?),note=? WHERE seq=?", now(), 'Released to the importer after customs clearance', lot.seq);
      await d.run("UPDATE entries SET status='refund_due' WHERE lot_id=? AND status='applied' AND amount>0", lot.id); await settleEntries(d, lot.id, 'Released to the importer after customs clearance');
      if (o) await d.run('UPDATE orders SET status=?,note=? WHERE id=?', o.status === 'paid' ? 'returning' : 'cancelled', 'Released to the importer after customs clearance', o.id);
      await wh.setGoods(d, lot.goods_id, user, 'out', 'out', { as: 'return', ref, note: 'released to the importer' }); await audit(user, 'lot.release', lot.id, ref, d);
    });
    notify(); ok(res);
  });
  const checkOrderAccess = (user, o) => {
    if (user.role === 'branch' && o.org_id !== user.org_id) fail(403, 'forbidden');
    if (user.role === 'bidder' && o.buyer_id !== user.id) fail(403, 'forbidden');
  };
  route('POST', '/api/orders/:id/approve', async ({ user, body, params, res }) => {
    needDuty(user); const s = await settings(); // Art. 7(7): the branch manager approves
    await db.tx(async (d) => {
      const { o, lot } = await lockOrder(d, Number(params[0])); checkOrderAccess(user, o); if (o.status !== 'awaiting_approval') fail(409, 'bad_state');
      if (body.decision === 'reject') {
        const why = str(body.reason, 5, 200, 'need_reason');
        await d.run("UPDATE entries SET status='refund_due',note='Not approved by the branch manager' WHERE lot_id=? AND user_id=? AND amount>0", lot.id, o.buyer_id);
        await d.run("UPDATE orders SET status='cancelled',note=? WHERE id=?", 'Result not approved: ' + why, o.id); await backToStock(d, lot, 'Result not approved by the branch manager: ' + why, 'default', user);
        await audit(user, 'order.reject', lot.id, why, d);
      } else {
        await d.run("UPDATE orders SET status='awaiting_payment',due_at=? WHERE id=?", R.deadline(now(), lot.special ? num(s.specialPayDays, 1) : num(s.paymentDays, 3), R.parseHolidays(s.holidays)), o.id); await d.run('UPDATE lots SET approved_at=? WHERE seq=?', now(), lot.seq);
        await audit(user, 'order.approve', lot.id, null, d);
      }
    });
    notify(); ok(res);
  });
  // Art. 12(1): the buyer asks with a reason, the branch manager decides, once
  route('POST', '/api/orders/:id/extend', async ({ user, body, params, res }) => {
    need(user, 'bidder', 'branch', 'admin'); const s = await settings();
    await db.tx(async (d) => {
      const { o } = await lockOrder(d, Number(params[0])); checkOrderAccess(user, o);
      if (o.status !== 'awaiting_payment' || o.extended || o.due_at <= now() || num(s.extendDays, 7) < 1) fail(409, 'bad_state');
      if (user.role === 'bidder') {
        if (o.ext_status) fail(409, 'ext_asked'); await d.run("UPDATE orders SET ext_status='asked',ext_reason=? WHERE id=?", str(body.reason, 10, 300, 'need_reason'), o.id); await audit(user, 'order.extend_ask', o.lot_id, null, d); return;
      }
      needDuty(user);
      if (body.decision === 'refuse') await d.run("UPDATE orders SET ext_status='refused' WHERE id=?", o.id);
      else await d.run("UPDATE orders SET due_at=?,extended=1,ext_status='granted',ext_reason=? WHERE id=?", R.deadline(o.due_at, num(s.extendDays, 7), R.parseHolidays(s.holidays)), o.ext_reason || str(body.reason, 5, 300, 'need_reason'), o.id);
      await audit(user, body.decision === 'refuse' ? 'order.extend_refuse' : 'order.extend', o.lot_id, null, d);
    });
    notify(); ok(res);
  });
  // The buyer reports the bank receipt; the clock stops until the branch has checked it
  route('POST', '/api/orders/:id/paynote', async ({ user, body, params, res }) => {
    need(user, 'bidder'); const ref = str(body.ref, 4, 60, 'bad_reference');
    await db.tx(async (d) => {
      const { o } = await lockOrder(d, Number(params[0])); checkOrderAccess(user, o); if (o.status !== 'awaiting_payment' || (o.due_at <= now() && !o.pay_ref)) fail(409, 'bad_state');
      await d.run('UPDATE orders SET pay_ref=?,pay_sent_at=? WHERE id=?', ref, now(), o.id); await audit(user, 'order.paynote', o.lot_id, ref, d);
    });
    notify(); ok(res);
  });
  route('POST', '/api/orders/:id/status', async ({ user, body, params, res }) => {
    const st = body.status, allowed = { paid: 'awaiting_payment', notfound: 'awaiting_payment', collected: 'paid', unclaimed: 'paid', returned: 'returning' }[st]; if (!allowed) fail(400, 'bad_input');
    needDuty(user, ...(st === 'unclaimed' ? [] : st === 'collected' ? ['sales', 'store'] : ['sales'])); const s = await settings(), hol = R.parseHolidays(s.holidays);
    await db.tx(async (d) => {
      const { o, lot } = await lockOrder(d, Number(params[0])); checkOrderAccess(user, o);
      if (o.status !== allowed) fail(409, 'bad_state');
      if (st === 'paid') { // collection is due with the payment; a late check by the branch never costs the buyer
        const by = Math.max(o.due_at, R.deadline(now(), 1, hol));
        await d.run("UPDATE orders SET status='paid',paid_at=?,pay_ref=?,pickup_by=?,lapse_at=? WHERE id=?", now(), o.pay_ref || str(body.ref, 2, 60, 'bad_reference'), by, R.deadline(by, num(s.pickupDays, 15), hol), o.id);
      } else if (st === 'notfound') { if (!o.pay_ref) fail(409, 'bad_state'); await d.run("UPDATE orders SET pay_ref='',pay_sent_at=NULL,note='The branch did not find the reported payment' WHERE id=?", o.id); }
      else if (st === 'collected') {
        if (o.lapse_at && now() > o.lapse_at && user.role !== 'admin') fail(409, 'lapsed');
        const rec = str(body.receiver, 2, 80, 'need_receiver'), plate = typeof body.plate === 'string' ? body.plate.trim().slice(0, 30) : '';
        await d.run("UPDATE orders SET status='collected',collected_at=?,receiver=?,plate=?,rent_paid=? WHERE id=?", now(), rec, plate, orderOut(o, s).rent, o.id);
        await wh.setGoods(d, lot.goods_id, user, 'out', 'out', { as: lot.special ? 'special' : 'auction', value: o.amount, ref: lot.id, note: rec + (plate ? ' · ' + plate : '') });
      } else if (st === 'unclaimed') { // Art. 12(4): only after the 15 working days; everything paid goes to the state
        if (!o.lapse_at || now() <= o.lapse_at) fail(409, 'too_early', { until: o.lapse_at });
        await forfeit(d, o, lot, 'Goods not collected in time'); await d.run("UPDATE orders SET status='unclaimed' WHERE id=?", o.id); await backToStock(d, lot, 'Paid but not collected in time', 'default', user);
      } else await d.run("UPDATE orders SET status='returned' WHERE id=?", o.id);
      await audit(user, 'order.' + st, o.lot_id, null, d);
    });
    notify(); ok(res);
  });
  route('POST', '/api/orders/:id/surplus', async ({ user, body, params, res }) => {
    needDuty(user);
    await db.tx(async (d) => {
      const { o, lot } = await lockOrder(d, Number(params[0])); checkOrderAccess(user, o); if (lot.src === 'seized' || !['paid', 'collected'].includes(o.status)) fail(409, 'bad_state');
      if (body.to) {
        if (o.sur_status !== 'waiting') fail(409, 'bad_state'); if (body.to === 'state' && now() <= o.sur_by) fail(409, 'too_early', { until: o.sur_by }); if (body.to === 'paid_out' && now() > o.sur_by) fail(409, 'bad_state');
        if (!['state', 'paid_out'].includes(body.to)) fail(400, 'bad_input');
        await d.run('UPDATE orders SET sur_status=?,sur_ref=? WHERE id=?', body.to, str(body.ref, 2, 60, 'need_ref'), o.id);
      } else {
        if (o.sur_status && o.sur_status !== 'waiting') fail(409, 'bad_state');
        const a = int(body.duties, 0, 1e12, 'bad_price'), c = int(body.costs, 0, 1e12, 'bad_price'), left = Math.max(0, o.amount - a - c);
        await d.run('UPDATE orders SET sur_duties=?,sur_costs=?,surplus=?,sur_status=?,sur_by=? WHERE id=?', a, c, left, left ? 'waiting' : 'none', R.addMonths(o.collected_at || o.paid_at, 6), o.id);
      }
      await audit(user, 'order.surplus', o.lot_id, body.to || null, d);
    });
    notify(); ok(res);
  });

  /* branch workspace: everything a branch works with, in one call */
  route('GET', '/api/branch/work', async ({ user, res }) => {
    need(user, 'branch'); await closeDue(); const s = await settings(), hol = R.parseHolidays(s.holidays), st = await stateFor(user), first = R.earliestOpening(now(), num(s.noticeFirst, 7), hol), again = R.earliestOpening(now(), num(s.noticeRepeat, 5), hol);
    const lots = (await db.all('SELECT l.*, g.no g_no, g.qty g_qty, g.unit g_unit, g.condition g_condition, g.spec g_spec, (SELECT name FROM users WHERE id=l.winner_id) winner_name FROM lots l LEFT JOIN goods g ON g.id=l.goods_id WHERE l.org_id=? ORDER BY l.seq DESC LIMIT 500', user.org_id));
    const res2 = new Map(); for (const b of await db.all("SELECT b.lot_id, u.name, MAX(b.amount) amount FROM bids b JOIN users u ON u.id=b.user_id JOIN lots l ON l.id=b.lot_id WHERE l.org_id=? AND l.status IN ('sold','unsold') GROUP BY 1,2,b.user_id ORDER BY 3 DESC", user.org_id)) { if (!res2.has(b.lot_id)) res2.set(b.lot_id, []); res2.get(b.lot_id).push({ name: b.name, amt: b.amount }); }
    for (const l of lots) if (res2.has(l.id)) l.results = res2.get(l.id);
    const staff = user.duty === 'manager' ? (await db.all('SELECT * FROM users WHERE parent_id=? ORDER BY name', user.org_id)).map((u) => ({ id: u.id, name: u.name, username: u.username, duty: u.duty, status: u.status, lastLogin: u.last_login })) : [];
    send(res, 200, { me: st.me, settings: st.settings, now: now(), org: st.orgs.find((o) => o.id === user.org_id) || {}, lots: lots.map((l) => Object.assign(pubLot(l, null, null, new Map(), s, hol), { goodsId: l.goods_id, basis: l.basis, resale: l.resale, winner: l.winner_name })), goods: await wh.listGoods(user.org_id), disposals: await wh.listDisposals(user.org_id), staff,
      calendar: { first: R.dayStart(first), again: R.dayStart(again), days: R.workDaysFrom(R.dayNo(now()) + 1, 45, hol) } });
  });
  route('POST', '/api/branch/staff', async ({ user, body, res }) => {
    needDuty(user); need(user, 'branch'); const name = str(body.name, 2, 80, 'bad_name'), username = userName(body.username), duty = ['manager', 'sales', 'store'].includes(body.duty) ? body.duty : fail(400, 'bad_input'), password = genPassword(); let r;
    try { r = await db.run("INSERT INTO users(username,name,role,pass,kind,parent_id,duty,must_change,created_at) VALUES(?,?,'branch',?,'branch',?,?,1,?) RETURNING id", username, name, await hashPw(password), user.org_id, duty, now()); } catch (e) { if (isUnique(e)) fail(409, 'username_taken'); throw e; }
    await audit(user, 'staff.create', username, duty); send(res, 200, { id: r.rows[0].id, username, name, password });
  });
  route('PATCH', '/api/branch/staff/:id', async ({ user, body, params, res }) => {
    needDuty(user); need(user, 'branch'); const u = await db.get('SELECT * FROM users WHERE id=? AND parent_id=?', Number(params[0]) || 0, user.org_id), out = { ok: true }; if (!u) fail(404, 'not_found'); if (u.id === user.id) fail(409, 'self');
    if (body.duty !== undefined) { if (!['manager', 'sales', 'store'].includes(body.duty)) fail(400, 'bad_input'); await db.run('UPDATE users SET duty=? WHERE id=?', body.duty, u.id); }
    if (body.status !== undefined) { if (!['active', 'suspended'].includes(body.status)) fail(400, 'bad_input'); await db.run('UPDATE users SET status=? WHERE id=?', body.status, u.id); }
    if (body.resetPassword) { out.password = genPassword(); await db.run('UPDATE users SET pass=?,must_change=1 WHERE id=?', await hashPw(out.password), u.id); }
    if (body.resetTotp) await reset2fa(user, u);
    if (body.status === 'suspended' || body.resetPassword) await db.run('DELETE FROM sessions WHERE user_id=?', u.id);
    await audit(user, 'staff.update', u.username, Object.keys(body).join(',')); send(res, 200, out);
  });

  /* bidder: profile, entry to a lot, complaints */
  async function saveProfile(id, body) {
    const f = { bank_name: ['bank', 60], bank_account: ['account', 40], bank_holder: ['holder', 80], cpo_payee: ['cpo', 80], office_address: ['address', 160], office_phone: ['phone', 40], view_info: ['view', 200] };
    for (const [col, [key, max]] of Object.entries(f)) if (body[key] !== undefined) await db.run('UPDATE users SET ' + col + '=? WHERE id=?', str(body[key], 0, max, 'bad_input'), id);
  }
  route('PATCH', '/api/profile', async ({ user, body, res }) => {
    need(user, 'bidder', 'branch');
    if (user.role === 'bidder') {
      if (body.tin !== undefined) { const v = String(body.tin).trim(); if (v && !/^\d{10}$/.test(v)) fail(400, 'bad_tin'); await db.run('UPDATE users SET tin=? WHERE id=?', v, user.id); }
      if (body.license !== undefined) await db.run('UPDATE users SET license=? WHERE id=?', str(body.license, 0, 40, 'bad_input'), user.id);
      if (body.licenseUntil !== undefined) await db.run('UPDATE users SET license_until=? WHERE id=?', body.licenseUntil ? int(body.licenseUntil, 1, 4e12) : 0, user.id);
    } else { needDuty(user); await saveProfile(user.org_id, body); }
    await audit(user, 'profile.update', user.username); notify(); ok(res);
  });
  route('POST', '/api/lots/:id/entry', async ({ user, body, params, res }) => {
    need(user, 'bidder'); limit('entry:' + user.id, 30, 3600000);
    if (banned(user)) fail(403, 'banned', { until: user.ban_until });
    const lot = await db.get('SELECT * FROM lots WHERE id=?', params[0]); if (!lot || lot.status !== 'open' || lot.end_at <= now() || lot.tie_users) fail(409, 'closed'); // no new bidders in a re-bid round, Art. 7(6)
    const s = await settings(), r = reqFor(lot, s);
    if (r.tin && !/^\d{10}$/.test(user.tin)) fail(409, 'need_tin'); if (r.license && (!user.license || user.license_until < now())) fail(409, user.license && user.license_until ? 'license_expired' : 'need_license'); // Art. 6(5)(1)(a): a renewed licence
    if (r.adult && !user.citizen18 && body.adult !== true) fail(409, 'need_adult'); // Art. 6(5)(1)(b)
    // Art. 6(6)(2)-(3): the importer, or the person the goods were seized from, may not bid
    const g = lot.goods_id ? await db.get('SELECT owner_name,owner_tin FROM goods WHERE id=?', lot.goods_id) : null, flat = (v) => String(v || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (g && ((g.owner_tin && g.owner_tin === user.tin) || (g.owner_name && flat(g.owner_name) === flat(user.name)))) fail(403, 'is_owner');
    if (body.attest !== true) fail(400, 'attest_required');
    if (r.adult && !user.citizen18) await db.run('UPDATE users SET citizen18=1 WHERE id=?', user.id);
    let status;
    await db.tx(async (d) => { // the lot is locked, so the sale cannot close between the check and the write
    const cur = await d.get('SELECT status,end_at,tie_users FROM lots WHERE id=? FOR UPDATE', lot.id); if (!cur || cur.status !== 'open' || cur.end_at <= now() || cur.tie_users) fail(409, 'closed');
    const old = await d.get('SELECT * FROM entries WHERE lot_id=? AND user_id=?', lot.id, user.id);
    if (old && old.status !== 'rejected') fail(409, 'entry_exists');
    let docRef = null, cpoNo = null, cpoBank = null; status = 'approved';
    if (r.doc) {
      docRef = str(body.docRef, 4, 40, 'bad_reference').toUpperCase(); if (r.security) { cpoNo = str(body.cpoNo, 3, 40, 'bad_cpo'); cpoBank = str(body.cpoBank, 2, 60, 'bad_cpo'); }
      if (await d.get("SELECT 1 AS x FROM entries WHERE doc_ref=? AND status!='rejected'", docRef)) fail(409, 'reference_used');
      status = 'pending';
    }
    try {
      if (old) await d.run('UPDATE entries SET doc_ref=?,cpo_no=?,cpo_bank=?,amount=?,attest=1,status=?,note=NULL,created_at=?,decided_at=NULL WHERE id=?', docRef, cpoNo, cpoBank, r.security, status, now(), old.id);
      else await d.run('INSERT INTO entries(lot_id,user_id,doc_ref,cpo_no,cpo_bank,amount,attest,status,created_at) VALUES(?,?,?,?,?,?,1,?,?)', lot.id, user.id, docRef, cpoNo, cpoBank, r.security, status, now());
    } catch (e) { if (isUnique(e)) fail(409, /doc_?ref/.test(e.constraint || '') ? 'reference_used' : 'entry_exists'); throw e; }
    });
    await audit(user, 'entry.submit', lot.id); notify(); send(res, 200, { status });
  });
  const entryForDecision = async (user, id) => {
    const e = await db.get('SELECT e.*, l.org_id FROM entries e JOIN lots l ON l.id=e.lot_id WHERE e.id=?', Number(id)); if (!e) fail(404, 'not_found');
    if (user.role === 'branch' && e.org_id !== user.org_id) fail(403, 'forbidden'); return e;
  };
  route('POST', '/api/entries/:id/decide', async ({ user, body, params, res }) => {
    needDuty(user, 'sales'); const e = await entryForDecision(user, params[0]);
    const approve = body.decision === 'approve'; if (!approve && body.decision !== 'reject') fail(400, 'bad_input');
    const note = approve ? null : str(typeof body.note === 'string' && body.note.trim() ? body.note : 'Payment or cheque not verified', 1, 200);
    const r = await db.run("UPDATE entries SET status=?,note=?,decided_at=?,decided_by=? WHERE id=? AND status='pending'", approve ? 'approved' : 'rejected', note, now(), user.username, e.id);
    if (!r.rowCount) fail(409, 'already_decided');
    await audit(user, approve ? 'entry.approve' : 'entry.reject', e.lot_id, 'user ' + e.user_id); notify(); ok(res);
  });
  route('POST', '/api/entries/:id/refund', async ({ user, body, params, res }) => {
    needDuty(user, 'sales'); const e = await entryForDecision(user, params[0]);
    const r = await db.run("UPDATE entries SET status='refunded',refund_ref=? WHERE id=? AND status='refund_due'", str(body.ref || 'returned', 1, 60, 'bad_input'), e.id);
    if (!r.rowCount) fail(409, 'bad_state');
    await audit(user, 'entry.refund', e.lot_id, 'user ' + e.user_id); notify(); ok(res);
  });
  route('POST', '/api/lots/:id/complaint', async ({ user, body, params, res }) => {
    need(user, 'bidder'); limit('cmp:' + user.id, 10, 3600000);
    const lot = await db.get('SELECT * FROM lots WHERE id=?', params[0]); if (!lot || !lot.closed_at) fail(409, 'bad_state');
    const s = await settings(), from = lot.approved_at || (lot.status === 'sold' ? now() : lot.closed_at);
    if (!(await db.get('SELECT 1 AS x FROM entries WHERE lot_id=? AND user_id=?', lot.id, user.id))) fail(403, 'forbidden');
    if (now() > R.deadline(from, num(s.complaintDays, 3), R.parseHolidays(s.holidays))) fail(409, 'complaint_late');
    await db.run('INSERT INTO complaints(lot_id,user_id,body,created_at) VALUES(?,?,?,?)', lot.id, user.id, str(body.body, 5, 1000, 'bad_input'), now()); await audit(user, 'complaint.submit', lot.id); notify(); ok(res);
  });
  route('POST', '/api/complaints/:id/reply', async ({ user, body, params, res }) => {
    needDuty(user, 'sales'); const c = await db.get('SELECT c.*, l.org_id FROM complaints c JOIN lots l ON l.id=c.lot_id WHERE c.id=?', Number(params[0])); if (!c) fail(404, 'not_found');
    if (user.role === 'branch' && c.org_id !== user.org_id) fail(403, 'forbidden');
    await db.run("UPDATE complaints SET reply=?,status='answered',replied_at=? WHERE id=?", str(body.reply, 1, 1000, 'bad_input'), now(), c.id); await audit(user, 'complaint.reply', c.lot_id); notify(); ok(res);
  });

  /* admin */
  route('GET', '/api/admin/overview', async ({ user, res }) => {
    adm(user); await closeDue();
    const c = async (sql, ...p) => (await db.get(sql, ...p)).n;
    const [branches, activeBranches, bidders, openLots, liveLots, listedValue, soldLots, soldValue, fees, feesDue, awaiting, awaitingValue, unsold, byBranch, closingSoon] = await Promise.all([
      c("SELECT COUNT(*) n FROM users WHERE role='branch' AND parent_id IS NULL"), c("SELECT COUNT(*) n FROM users WHERE role='branch' AND status='active' AND parent_id IS NULL"),
      c("SELECT COUNT(*) n FROM users WHERE role='bidder'"), c("SELECT COUNT(*) n FROM lots WHERE status='open'"), c("SELECT COUNT(*) n FROM lots WHERE status='open' AND mode='live'"),
      c("SELECT COALESCE(SUM(initial),0) n FROM lots WHERE status='open'"), c("SELECT COUNT(*) n FROM lots WHERE status='sold'"), c("SELECT COALESCE(SUM(final_price),0) n FROM lots WHERE status='sold'"),
      c("SELECT COALESCE(SUM(fee),0) n FROM orders WHERE status IN ('paid','collected')"), c("SELECT COALESCE(SUM(fee),0) n FROM orders WHERE status='awaiting_payment'"),
      c("SELECT COUNT(*) n FROM orders WHERE status='awaiting_payment'"), c("SELECT COALESCE(SUM(total),0) n FROM orders WHERE status='awaiting_payment'"),
      c("SELECT COUNT(*) n FROM lots WHERE status='unsold'"),
      db.all("SELECT u.name, u.status, (SELECT COUNT(*) FROM lots WHERE org_id=u.id AND status='open') AS \"open\", (SELECT COUNT(*) FROM lots WHERE org_id=u.id AND status='sold') AS sold, (SELECT COALESCE(SUM(final_price),0) FROM lots WHERE org_id=u.id AND status='sold') AS \"value\" FROM users u WHERE u.role='branch' AND u.parent_id IS NULL ORDER BY 5 DESC, 3 DESC, u.name"),
      db.all("SELECT l.id,l.title,l.end_at,(SELECT name FROM users WHERE id=l.org_id) org FROM lots l WHERE l.status='open' ORDER BY l.end_at LIMIT 6"),
    ]);
    send(res, 200, { branches, activeBranches, bidders, openLots, liveLots, listedValue, soldLots, soldValue, fees, feesDue, awaiting, awaitingValue, unsold, byBranch, closingSoon });
  });
  route('GET', '/api/admin/branches', async ({ user, res }) => {
    adm(user);
    const rows = await db.all("SELECT u.*, COALESCE((SELECT updated FROM logos WHERE owner=CAST(u.id AS TEXT)),0) logo, (SELECT COUNT(*) FROM lots WHERE org_id=u.id) lots, (SELECT COUNT(*) FROM lots WHERE org_id=u.id AND status='open') AS \"open\" FROM users u WHERE role='branch' AND parent_id IS NULL ORDER BY name");
    send(res, 200, { branches: rows.map((u) => Object.assign(userRow(u), { lots: u.lots, open: u.open })) });
  });
  route('POST', '/api/admin/branches', async ({ user, body, res }) => {
    adm(user); const name = str(body.name, 2, 80, 'bad_name'), username = userName(body.username);
    const password = body.password ? body.password : genPassword(); if (!okPassword(password)) fail(400, 'bad_password');
    const kind = body.kind === undefined ? 'branch' : body.kind; if (!['branch', 'organization'].includes(kind)) fail(400, 'bad_input');
    let r;
    try { r = await db.run("INSERT INTO users(username,name,role,pass,kind,must_change,created_at) VALUES(?,?,'branch',?,?,1,?) RETURNING id", username, name, await hashPw(password), kind, now()); }
    catch (e) { if (isUnique(e)) fail(409, 'username_taken'); throw e; }
    await audit(user, 'branch.create', username, name); notify(); send(res, 200, { id: r.rows[0].id, username, name, kind, password });
  });
  route('PATCH', '/api/admin/branches/:id', async ({ user, body, params, res }) => {
    adm(user); const b = await db.get("SELECT * FROM users WHERE id=? AND role='branch' AND parent_id IS NULL", Number(params[0])); if (!b) fail(404, 'not_found');
    const out = { ok: true };
    if (body.name !== undefined) { await db.run('UPDATE users SET name=? WHERE id=?', str(body.name, 2, 80, 'bad_name'), b.id); await audit(user, 'branch.rename', b.username, body.name); }
    if (body.kind !== undefined) { if (!['branch', 'organization'].includes(body.kind)) fail(400, 'bad_input'); await db.run('UPDATE users SET kind=? WHERE id=?', body.kind, b.id); await audit(user, 'branch.kind', b.username, body.kind); }
    await saveProfile(b.id, body);
    if (body.status !== undefined) {
      if (!['active', 'suspended'].includes(body.status)) fail(400, 'bad_input');
      await db.run('UPDATE users SET status=? WHERE id=?', body.status, b.id); if (body.status === 'suspended') await db.run('DELETE FROM sessions WHERE user_id=?', b.id);
      await audit(user, 'branch.' + body.status, b.username);
    }
    if (body.resetTotp) await reset2fa(user, b);
    if (body.resetPassword) { const pw = body.password || genPassword(); if (!okPassword(pw)) fail(400, 'bad_password'); await db.run('UPDATE users SET pass=?,must_change=1 WHERE id=?', await hashPw(pw), b.id); await db.run('DELETE FROM sessions WHERE user_id=?', b.id); out.password = pw; await audit(user, 'branch.password', b.username); }
    notify(); send(res, 200, out);
  });
  route('DELETE', '/api/admin/branches/:id', async ({ user, params, res }) => {
    adm(user); const b = await db.get("SELECT * FROM users WHERE id=? AND role='branch' AND parent_id IS NULL", Number(params[0])); if (!b) fail(404, 'not_found');
    if (await db.get('SELECT 1 AS x FROM lots WHERE org_id=? UNION ALL SELECT 1 FROM goods WHERE org_id=?', b.id, b.id)) fail(409, 'has_lots');
    await db.run('DELETE FROM users WHERE id=?', b.id); await db.run('DELETE FROM logos WHERE owner=?', String(b.id)); await audit(user, 'branch.delete', b.username); notify(); ok(res);
  });
  route('GET', '/api/admin/users', async ({ user, res, url }) => {
    adm(user); const role = url.searchParams.get('role') === 'admin' ? 'admin' : 'bidder';
    const rows = await db.all('SELECT u.*, (SELECT COUNT(DISTINCT lot_id) FROM bids WHERE user_id=u.id) bids FROM users u WHERE role=? ORDER BY created_at DESC LIMIT 500', role);
    send(res, 200, { users: rows.map((u) => Object.assign(userRow(u), { bids: u.bids })) });
  });
  route('POST', '/api/admin/users', async ({ user, body, res }) => {
    adm(user); const name = str(body.name, 2, 80, 'bad_name'), username = userName(body.username), password = body.password ? body.password : genPassword(); if (!okPassword(password)) fail(400, 'bad_password');
    let r;
    try { r = await db.run("INSERT INTO users(username,name,role,pass,must_change,created_at) VALUES(?,?,'admin',?,1,?) RETURNING id", username, name, await hashPw(password), now()); }
    catch (e) { if (isUnique(e)) fail(409, 'username_taken'); throw e; }
    await audit(user, 'admin.create', username); send(res, 200, { id: r.rows[0].id, username, name, password });
  });
  route('PATCH', '/api/admin/users/:id', async ({ user, body, params, res }) => {
    adm(user); const u = await db.get("SELECT * FROM users WHERE id=? AND role IN ('admin','bidder')", Number(params[0])); if (!u) fail(404, 'not_found');
    const out = { ok: true };
    if (body.status !== undefined) {
      if (!['active', 'suspended'].includes(body.status)) fail(400, 'bad_input'); if (u.id === user.id) fail(409, 'self');
      await db.run('UPDATE users SET status=? WHERE id=?', body.status, u.id); if (body.status === 'suspended') await db.run('DELETE FROM sessions WHERE user_id=?', u.id); await audit(user, 'user.' + body.status, u.username);
    }
    if (body.unban) { await db.run('UPDATE users SET ban_until=0 WHERE id=?', u.id); await db.run('DELETE FROM forfeits WHERE user_id=?', u.id); await audit(user, 'user.unban', u.username); }
    if (body.resetPassword) { const pw = body.password || genPassword(); if (!okPassword(pw)) fail(400, 'bad_password'); await db.run('UPDATE users SET pass=?,must_change=? WHERE id=?', await hashPw(pw), u.role === 'admin' ? 1 : 0, u.id); await db.run('DELETE FROM sessions WHERE user_id=?', u.id); out.password = pw; await audit(user, 'user.password', u.username); }
    if (body.resetTotp && u.role === 'admin') { if (u.id === user.id) fail(409, 'self'); await reset2fa(user, u); }
    send(res, 200, out);
  });
  route('GET', '/api/admin/lots', async ({ user, res }) => {
    adm(user); await closeDue();
    const rows = await db.all('SELECT l.*, (SELECT name FROM users WHERE id=l.org_id) org, (SELECT name FROM users WHERE id=l.winner_id) winner FROM lots l ORDER BY l.created_at DESC LIMIT 500');
    send(res, 200, { lots: rows.map((l) => ({ id: l.id, title: l.title, org: l.org, mode: l.mode, status: l.status, initial: l.initial, price: l.price, finalPrice: l.final_price, bidders: l.bidders, end: l.end_at, winner: l.winner, note: l.note, created: l.created_at })) });
  });
  route('GET', '/api/admin/lots/:id/bids', async ({ user, params, res }) => {
    adm(user); const l = await db.get('SELECT mode,status,bidders,tie_users FROM lots WHERE id=?', params[0]); if (!l) fail(404, 'not_found');
    if (l.mode === 'sealed' && l.status === 'open') return send(res, 200, { sealed: true, count: l.bidders, bids: [] }); // nobody opens the box early, administrators included
    send(res, 200, { bids: await db.all('SELECT b.amount,b.ref,b.created_at,u.name,u.phone FROM bids b JOIN users u ON u.id=b.user_id WHERE b.lot_id=? ORDER BY b.amount DESC, b.id', params[0]) });
  });
  route('POST', '/api/admin/lots/:id/cancel', async ({ user, body, params, res }) => {
    adm(user); const reason = str(body.reason, 5, 200, 'need_reason');
    await db.tx(async (d) => {
      const lot = await d.get('SELECT * FROM lots WHERE id=? FOR UPDATE', params[0]); if (!lot) fail(404, 'not_found'); if (lot.status !== 'open') fail(409, 'closed');
      await d.run("UPDATE lots SET status='cancelled',closed_at=?,note=? WHERE seq=?", now(), reason, lot.seq);
      await settleEntries(d, lot.id, 'The sale was cancelled');
      await wh.setGoods(d, lot.goods_id, user, 'stored', 'back', { ref: lot.id, note: reason }); await audit(user, 'lot.cancel', lot.id, reason, d);
    });
    notify(); ok(res);
  });
  route('POST', '/api/admin/lots/:id/extend', async ({ user, body, params, res }) => {
    adm(user); const h = int(body.hours, 1, 24 * 30, 'bad_input');
    await db.tx(async (d) => {
      const lot = await d.get('SELECT * FROM lots WHERE id=? FOR UPDATE', params[0]); if (!lot) fail(404, 'not_found'); if (lot.status !== 'open') fail(409, 'closed');
      await d.run('UPDATE lots SET end_at=end_at+? WHERE seq=?', h * 3600000, lot.seq); await audit(user, 'lot.extend', lot.id, h + ' h', d);
    });
    notify(); ok(res);
  });
  const ORDER_SQL = 'SELECT o.*, l.title, (SELECT name FROM users WHERE id=o.org_id) org_name, (SELECT name FROM users WHERE id=o.buyer_id) buyer_name, (SELECT phone FROM users WHERE id=o.buyer_id) buyer_phone FROM orders o JOIN lots l ON l.id=o.lot_id';
  route('GET', '/api/admin/orders', async ({ user, res }) => {
    adm(user); await closeDue(); const s = await settings();
    send(res, 200, { orders: (await db.all(ORDER_SQL + ' ORDER BY o.created_at DESC LIMIT 500')).map((o) => Object.assign(orderOut(o, s), { branch: o.org_name })) });
  });
  route('GET', '/api/admin/orders.csv', async ({ user, res }) => {
    adm(user); const q = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const rows = await db.all(ORDER_SQL + ' ORDER BY o.created_at');
    const csv = ['Lot,Title,Branch,Buyer,Buyer phone,Winning bid,Fee,Total,Status,Date'].concat(rows.map((o) => [o.lot_id, o.title, o.org_name, o.buyer_name, o.buyer_phone, o.amount, o.fee, o.total, o.status, R.ymd(R.dayNo(o.created_at))].map(q).join(','))).join('\n');
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="chereta-orders.csv"', 'Cache-Control': 'no-store' }); res.end('\ufeff' + csv);
  });
  route('GET', '/api/admin/entries', async ({ user, res, url }) => {
    adm(user); const st = url.searchParams.get('status'), q = ['pending', 'approved', 'rejected', 'applied', 'refund_due', 'refunded', 'forfeited'].includes(st) ? st : 'pending';
    send(res, 200, { entries: (await db.all(ENTRY_SQL + ' WHERE e.status=? ORDER BY e.id DESC LIMIT 300', q)).map(entryOut) });
  });
  route('GET', '/api/admin/complaints', async ({ user, res }) => { adm(user); send(res, 200, { complaints: (await db.all(CMP_SQL + ' ORDER BY c.id DESC LIMIT 200')).map(cmpOut) }); });
  // Compares the live settings with the draft directive
  const rulesCheck = (s) => Object.entries(R.DIRECTIVE).map(([key, [want, art, label]]) => ({ key, art, label, want, have: s[key], ok: String(s[key]) === want }));
  route('GET', '/api/admin/rules', async ({ user, res }) => {
    adm(user); const s = await settings(), c = async (q, ...p) => (await db.get(q, ...p)).n;
    const [noBank, noView, noDecision, openOld, heldLong] = await Promise.all([
      db.all("SELECT name FROM users WHERE role='branch' AND parent_id IS NULL AND status='active' AND (bank_account='' OR cpo_payee='') ORDER BY name"), db.all("SELECT name FROM users WHERE role='branch' AND parent_id IS NULL AND status='active' AND view_info='' ORDER BY name"),
      c("SELECT COUNT(*) n FROM goods WHERE status<>'out' AND src='seized' AND decision_ref=''"), c("SELECT COUNT(*) n FROM lots WHERE status='open' AND special=0 AND sec_pct<>?", num(R.DIRECTIVE.depositPercent[0])), c("SELECT COUNT(*) n FROM goods WHERE status='stored' AND hold='' AND created_at<?", now() - 180 * DAY),
    ]);
    send(res, 200, { rules: rulesCheck(s), noBank: noBank.map((x) => x.name), noView: noView.map((x) => x.name), noDecision, openOld, heldLong, holidays: s.holidays, year: new Date(now()).getUTCFullYear() });
  });
  route('POST', '/api/admin/rules/apply', async ({ user, res }) => {
    adm(user); const bad = rulesCheck(await settings()).filter((r) => !r.ok);
    await db.tx(async (d) => { for (const r of bad) await d.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', r.key, r.want); await audit(user, 'rules.apply', '', bad.map((r) => r.key + ' ' + r.have + '→' + r.want).join(', '), d); });
    notify(); send(res, 200, { changed: bad.length });
  });
  route('GET', '/api/admin/settings', async ({ user, res }) => { adm(user); send(res, 200, { settings: await settings(), logo: ((await db.get("SELECT updated FROM logos WHERE owner='site'")) || {}).updated || 0 }); });
  route('PUT', '/api/admin/settings', async ({ user, body, res }) => {
    adm(user);
    const n = (k, a, b) => () => String(int(body[k], a, b));
    const rules = { depositPercent: n('depositPercent', 0, 100), buyerFeePercent: n('buyerFeePercent', 0, 50), paymentDays: n('paymentDays', 1, 30), extendDays: n('extendDays', 0, 30), pickupDays: n('pickupDays', 1, 90), complaintDays: n('complaintDays', 1, 30), docFee: n('docFee', 0, 100000), specialMax: n('specialMax', 0, 1e9), noLicenceMax: n('noLicenceMax', 0, 1e9), noticeFirst: n('noticeFirst', 1, 30), noticeRepeat: n('noticeRepeat', 1, 30), require2fa: () => (body.require2fa === true || body.require2fa === 1 || body.require2fa === '1' ? '1' : '0'), enforceNotice: () => (body.enforceNotice === true || body.enforceNotice === 1 || body.enforceNotice === '1' ? '1' : '0'), minBidders: n('minBidders', 1, 10), tieHours: n('tieHours', 1, 240), rentPerDay: n('rentPerDay', 0, 1e7), antiSnipeMinutes: n('antiSnipeMinutes', 0, 30), specialPayDays: n('specialPayDays', 1, 10), holidays: () => str(body.holidays, 0, 4000), payInstructions: () => str(body.payInstructions, 0, 600), brandName: () => str(body.brandName, 1, 40), supportPhone: () => str(body.supportPhone, 0, 40), supportEmail: () => str(body.supportEmail, 0, 80), supportAddress: () => str(body.supportAddress, 0, 160) };
    const old = await settings(), vals = []; for (const [k, f] of Object.entries(rules)) if (body[k] !== undefined) vals.push([k, f()]);
    await db.tx(async (d) => { for (const [k, v] of vals) await d.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v); });
    await audit(user, 'settings.update', '', vals.filter(([k, v]) => old[k] !== v).map(([k, v]) => k + ' ' + String(old[k]).slice(0, 30) + '→' + v.slice(0, 30)).join(', ')); notify(); send(res, 200, { settings: await settings() });
  });
  route('GET', '/api/admin/audit', async ({ user, res }) => { adm(user); send(res, 200, { entries: await db.all('SELECT ts,actor,action,target,detail FROM audit ORDER BY id DESC LIMIT 300') }); });
  route('POST', '/api/admin/posts', async ({ user, body, res }) => {
    adm(user); const kind = body.kind === 'tender' ? 'tender' : 'news', title = str(body.title, 3, 140, 'bad_title'), text = str(body.body, 3, 1500, 'bad_input');
    const org = body.orgId ? int(body.orgId, 1, 1e9) : null, ref = typeof body.ref === 'string' ? body.ref.trim().slice(0, 60) : '', closes = body.closesAt ? int(body.closesAt, 1, 4e12) : null;
    const r = await db.run('INSERT INTO posts(kind,title,body,org_id,ref,closes_at,created_at) VALUES(?,?,?,?,?,?,?) RETURNING id', kind, title, text, org, ref, closes, now());
    await audit(user, 'post.create', kind, title); notify(); send(res, 200, { id: r.rows[0].id });
  });
  route('DELETE', '/api/admin/posts/:id', async ({ user, params, res }) => { adm(user); await db.run('DELETE FROM posts WHERE id=?', Number(params[0])); await audit(user, 'post.delete', params[0]); notify(); ok(res); });
  route('GET', '/api/events', async ({ res }) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n'); clients.add(res); res.on('close', () => clients.delete(res));
  });

  /* ---------- static files (the built React apps) ---------- */
  const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.map': 'application/json' };
  const fileCache = new Map();
  function serveStatic(req, res, pathname) {
    let rel; try { rel = decodeURIComponent(pathname); } catch (_) { res.writeHead(400); return res.end(); }
    if (rel === '/' || rel === '') rel = '/index.html'; if (rel === '/admin' || rel === '/admin/') rel = '/admin.html'; if (rel === '/branch' || rel === '/branch/') rel = '/branch.html';
    const full = path.normalize(path.join(publicDir, rel));
    if (!full.startsWith(publicDir + path.sep)) { res.writeHead(403); return res.end(); }
    let st; try { st = fs.statSync(full); } catch (e) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    if (!st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const ext = path.extname(full).toLowerCase(); let c = fileCache.get(full);
    if (!c || c.mtime !== st.mtimeMs) { const buf = fs.readFileSync(full); c = { mtime: st.mtimeMs, buf, gz: /\.(html|css|js|svg|json|txt)$/.test(ext) ? zlib.gzipSync(buf) : null }; fileCache.set(full, c); }
    const h = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': ['.png', '.svg', '.woff2'].includes(ext) ? 'public, max-age=86400' : 'no-cache' };
    if (c.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; res.writeHead(200, h); return res.end(c.gz); }
    res.writeHead(200, h); res.end(c.buf);
  }

  /* ---------- server ---------- */
  const SEC = {
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  };
  const server = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(SEC)) res.setHeader(k, v);
    if (secureCookie) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    let url; try { url = new URL(req.url, 'http://x'); } catch (_) { return send(res, 400, { error: 'bad_input' }); }
    try {
      if (!url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') fail(405, 'method');
        return serveStatic(req, res, url.pathname);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['x-requested-with'] !== 'chereta') fail(403, 'csrf');
      const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname)); if (!r) fail(404, 'not_found');
      let params; try { params = r.re.exec(url.pathname).slice(1).map(decodeURIComponent); } catch (_) { fail(400, 'bad_input'); }
      const body = req.method === 'GET' || req.method === 'DELETE' || req.method === 'HEAD' ? {} : await readBody(req);
      const user = await authUser(req);
      if (user && user.role !== 'bidder' && !user.totp_on && !TWO_FA_OK.test(url.pathname) && (await settings()).require2fa === '1') fail(403, 'need_2fa');
      await r.fn({ req, res, url, params, body, user });
    } catch (e) {
      if (res.headersSent) { try { res.end(); } catch (_) {} return; }
      if (e instanceof HttpError) { const h = e.code === 'too_many' ? { 'Retry-After': String(e.extra.retryAfter || 60) } : {}; return send(res, e.status, Object.assign({ error: e.code }, e.extra), h); }
      log('error', req.method, req.url, e && e.stack || e); send(res, 500, { error: 'server' });
    }
  });

  /* ---------- first start: create the administrator ---------- */
  async function ensureAdmin() {
    if (await db.get("SELECT 1 AS x FROM users WHERE role='admin'")) return null;
    const username = (process.env.ADMIN_USERNAME || 'admin').toLowerCase(), password = process.env.ADMIN_PASSWORD || genPassword();
    try {
      await db.run("INSERT INTO users(username,name,role,pass,must_change,created_at) VALUES(?,?,'admin',?,?,?)", username, 'Commission administrator', await hashPw(password), process.env.ADMIN_PASSWORD ? 0 : 1, now());
    } catch (e) { if (isUnique(e)) return null; throw e; }
    await audit(null, 'admin.bootstrap', username);
    return { username, password, generated: !process.env.ADMIN_PASSWORD };
  }
  let timer = null;
  const housekeeping = async () => {
    try { await closeDue(); await db.run('DELETE FROM sessions WHERE expires_at<?', now()); } catch (e) { log('housekeeping error', e.message); }
  };
  return {
    server, db, closeDue, hashPw, ensureAdmin, init, settings: () => settings(),
    setClock(fn) { clock = fn; },
    async listen(port) {
      await init();
      return new Promise((r) => server.listen(port, () => { timer = setInterval(housekeeping, 10000); timer.unref(); r(server.address().port); }));
    },
    async close() {
      clearInterval(timer); clearInterval(sweeper); clearTimeout(pending);
      for (const r of clients) r.end(); clients.clear();
      await new Promise((r) => { server.close(() => r()); server.closeAllConnections && server.closeAllConnections(); });
      if (closing) await closing.catch(() => {});
      await db.close();
    },
  };
}

module.exports = { createApp };

if (require.main === module) {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;
  (async () => {
    await app.init();
    const a = await app.ensureAdmin();
    if (a) {
      console.log('\n==============================================');
      console.log(' First start: administrator account created');
      console.log('   username: ' + a.username);
      console.log('   password: ' + a.password + (a.generated ? '   (change it after you sign in)' : ''));
      console.log('==============================================\n');
    }
    const p = await app.listen(port);
    console.log('Chereta is running on http://localhost:' + p + '  (admin console: /admin)');
  })().catch((e) => { console.error('Failed to start:', e.message); process.exit(1); });
  const stop = () => app.close().then(() => process.exit(0), () => process.exit(1)); process.on('SIGTERM', stop); process.on('SIGINT', stop);
}
