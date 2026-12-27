'use strict';
// Government customs warehouse: receiving, bin card, counts, holds, transfer / destruction / return, and reports.
const R = require('./rules');
const SRCS = ['uncleared', 'seized', 'abandoned'], CONDS = ['new', 'used', 'damaged', 'other'], HANDLING = ['normal', 'perishable', 'livestock', 'dangerous', 'cold', 'valuable'];
const KINDS = ['soe', 'gov', 'charity', 'nbe', 'heritage', 'destroy', 'return'];

module.exports = function warehouse(x) {
  const { db, route, send, fail, str, int, now, audit, notify, need, needDuty, settings, holidays } = x;
  const opt = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const cash = (v) => (v === undefined || v === null || v === '' ? 0 : int(v, 0, 1e12, 'bad_price'));

  const log = (d, id, actor, kind, o = {}) => d.run('INSERT INTO goods_log(goods_id,ts,actor,kind,qty,ref,note) VALUES(?,?,?,?,?,?,?)', id, now(), actor ? actor.name || actor.username : 'system', kind, o.qty == null ? null : o.qty, String(o.ref || ''), String(o.note || '').slice(0, 300));

  // Reads and checks the description of an item (shared by "receive goods" and "sell").
  function readGoods(b, cur) {
    const g = cur || {}, pick = (k, f) => (b[k] === undefined && cur ? g[k] : f(b[k]));
    const spec = cur ? JSON.parse(g.spec || '{}') : {};
    if (b.spec && typeof b.spec === 'object') for (const k of R.SPEC) if (b.spec[k] !== undefined) { const v = opt(String(b.spec[k]), 60); if (v) spec[k] = v; else delete spec[k]; }
    const o = {
      title: pick('title', (v) => str(v, 3, 120, 'bad_title')), descr: b.desc === undefined && cur ? g.descr : opt(b.desc, 1000),
      grp: pick('grp', (v) => (R.GROUPS[v] ? String(v) : fail(400, 'bad_group'))), src: pick('src', (v) => (SRCS.includes(v) ? v : fail(400, 'bad_input'))),
      decision_ref: b.ref === undefined && cur ? g.decision_ref : opt(b.ref, 60), owner_name: b.ownerName === undefined && cur ? g.owner_name : opt(b.ownerName, 80), owner_tin: b.ownerTin === undefined && cur ? g.owner_tin : opt(b.ownerTin, 10),
      qty: pick('qty', (v) => { const n = v === undefined || v === '' ? 1 : Number(v); if (!(n > 0 && n < 1e9)) fail(400, 'bad_qty'); return n; }), unit: pick('unit', (v) => opt(v, 20) || 'pcs'),
      condition: pick('condition', (v) => (CONDS.includes(v) ? v : fail(400, 'need_condition'))), spec: JSON.stringify(spec), handling: pick('handling', (v) => (HANDLING.includes(v) ? v : 'normal')),
      expires_at: b.expiresAt === undefined && cur ? g.expires_at : (b.expiresAt ? int(b.expiresAt, 1, 4e12) : 0), warehouse: pick('warehouse', (v) => opt(v, 60)), shelf: pick('shelf', (v) => opt(v, 60)),
      nbe_ref: b.nbeRef === undefined && cur ? g.nbe_ref : opt(b.nbeRef, 60), cif: pick('cif', cash), dutytax: pick('dutytax', cash), fob: pick('fob', cash), market: pick('market', cash),
      received_from: b.receivedFrom === undefined && cur ? g.received_from : opt(b.receivedFrom, 80),
    };
    if (o.owner_tin && !/^\d{10}$/.test(o.owner_tin)) fail(400, 'bad_owner_tin');
    if (o.grp === 'livestock' && o.handling === 'normal') o.handling = 'livestock';
    return o;
  }
  async function insertGoods(d, orgId, actor, g) {
    const keys = Object.keys(g);
    const id = (await d.run('INSERT INTO goods(org_id,created_at,created_by,' + keys.join(',') + ') VALUES(?,?,?,' + keys.map(() => '?').join(',') + ') RETURNING id', orgId, now(), actor.name || actor.username, ...keys.map((k) => g[k]))).rows[0].id;
    const no = (/^\d+$/.test(g.grp) ? g.grp : g.grp.slice(0, 3).toUpperCase()) + '-' + (1000 + id); // group code + running number (form 08)
    await d.run('UPDATE goods SET no=? WHERE id=?', no, id);
    await log(d, id, actor, 'in', { qty: g.qty, ref: g.decision_ref, note: [g.received_from, g.warehouse, g.shelf].filter(Boolean).join(' · ') });
    return { id, no };
  }
  async function setGoods(d, id, actor, status, kind, o = {}) {
    if (!id) return;
    if (status === 'out') await d.run("UPDATE goods SET status='out',closed_as=?,closed_value=?,closed_at=? WHERE id=?", o.as, o.value || 0, now(), id);
    else await d.run('UPDATE goods SET status=? WHERE id=?', status, id);
    await log(d, id, actor, kind, o);
  }

  const out = (g, admin) => ({
    id: g.id, no: g.no, title: g.title, desc: g.descr, grp: g.grp, src: g.src, ref: g.decision_ref, ownerName: g.owner_name, ownerTin: g.owner_tin, qty: g.qty, unit: g.unit, condition: g.condition, spec: JSON.parse(g.spec || '{}'),
    handling: g.handling, expiresAt: g.expires_at, warehouse: g.warehouse, shelf: g.shelf, hold: g.hold, nbeRef: g.nbe_ref, cif: g.cif, dutytax: g.dutytax, fob: g.fob, market: g.market, status: g.status, closedAs: g.closed_as, closedValue: g.closed_value, closedAt: g.closed_at,
    receivedFrom: g.received_from, countedAt: g.counted_at, countedQty: g.counted_qty, createdAt: g.created_at, createdBy: g.created_by, lotId: g.lot_id || '', lotStatus: g.lot_status || '', round: g.round || 0, resale: g.resale || '', ...(admin ? { orgId: g.org_id, branch: g.org_name } : {}),
  });
  const SQL = `SELECT g.*, l.id lot_id, l.status lot_status, l.round, l.resale, (SELECT name FROM users WHERE id=g.org_id) org_name
    FROM goods g LEFT JOIN LATERAL (SELECT id,status,round,resale FROM lots WHERE goods_id=g.id ORDER BY seq DESC LIMIT 1) l ON true`;
  const dispOut = (q) => ({ id: q.id, goodsId: q.goods_id, no: q.no, title: q.title, kind: q.kind, to: q.to_name, ref: q.ref, amount: q.amount, witness: q.witness, note: q.note, status: q.status, dueAt: q.due_at, receiver: q.receiver, plate: q.plate, createdAt: q.created_at, by: q.created_by, doneAt: q.done_at, qty: q.qty, unit: q.unit, branch: q.org_name });
  const DSQL = 'SELECT q.*, g.no, g.title, g.qty, g.unit, (SELECT name FROM users WHERE id=q.org_id) org_name FROM disposals q JOIN goods g ON g.id=q.goods_id';

  const listGoods = async (orgId) => (await db.all(SQL + ' WHERE g.org_id=? ORDER BY g.id DESC LIMIT 1000', orgId)).map((g) => out(g));
  const listDisposals = async (orgId) => (await db.all(DSQL + ' WHERE q.org_id=? ORDER BY q.id DESC LIMIT 300', orgId)).map(dispOut);

  async function mine(user, id, d, lock) {
    const g = await (d || db).get('SELECT * FROM goods WHERE id=?' + (lock ? ' FOR UPDATE' : ''), Number(id) || 0);
    if (!g) fail(404, 'not_found'); if (user.role === 'branch' && g.org_id !== user.org_id) fail(403, 'forbidden'); return g;
  }

  route('GET', '/api/admin/goods', async ({ user, res }) => {
    need(user, 'admin');
    const [g, q] = await Promise.all([db.all(SQL + ' ORDER BY g.id DESC LIMIT 2000'), db.all(DSQL + ' ORDER BY q.id DESC LIMIT 500')]);
    send(res, 200, { goods: g.map((r) => out(r, true)), disposals: q.map(dispOut) });
  });
  route('POST', '/api/goods', async ({ user, body, res }) => {
    needDuty(user, 'store', 'sales'); const g = readGoods(body);
    const r = await db.tx(async (d) => { const n = await insertGoods(d, user.org_id, user, g); await audit(user, 'goods.in', n.no, g.title, d); return n; });
    notify(); send(res, 200, r);
  });
  route('GET', '/api/goods/:id', async ({ user, params, res }) => {
    need(user, 'branch', 'admin'); await mine(user, params[0]);
    const g = await db.get(SQL + ' WHERE g.id=?', Number(params[0]));
    const [l, q] = await Promise.all([db.all('SELECT ts,actor,kind,qty,ref,note FROM goods_log WHERE goods_id=? ORDER BY id', g.id), db.all(DSQL + ' WHERE q.goods_id=? ORDER BY q.id DESC', g.id)]);
    send(res, 200, { goods: out(g, true), log: l, disposals: q.map(dispOut) });
  });
  route('PATCH', '/api/goods/:id', async ({ user, body, params, res }) => {
    needDuty(user, 'store', 'sales');
    await db.tx(async (d) => {
      const g = await mine(user, params[0], d, true); if (g.status === 'out' || g.status === 'listed') fail(409, 'goods_locked');
      const n = readGoods(body, g), ch = Object.keys(n).filter((k) => String(n[k]) !== String(g[k])); if (!ch.length) return;
      await d.run('UPDATE goods SET ' + ch.map((k) => k + '=?').join(',') + ' WHERE id=?', ...ch.map((k) => n[k]), g.id);
      await log(d, g.id, user, ch.some((k) => k === 'warehouse' || k === 'shelf') ? 'move' : 'edit', { note: ch.map((k) => k + ': ' + g[k] + ' → ' + n[k]).join('; ') });
      await audit(user, 'goods.edit', g.no, ch.join(','), d);
    });
    notify(); send(res, 200, { ok: true });
  });
  route('POST', '/api/goods/:id/count', async ({ user, body, params, res }) => {
    needDuty(user, 'store'); const n = Number(body.qty); if (!(n >= 0 && n < 1e9) || body.qty === '') fail(400, 'bad_qty');
    const diff = await db.tx(async (d) => {
      const g = await mine(user, params[0], d, true); if (g.status === 'out') fail(409, 'goods_locked');
      await d.run('UPDATE goods SET counted_at=?,counted_qty=? WHERE id=?', now(), n, g.id);
      await log(d, g.id, user, 'count', { qty: n, note: opt(body.note, 200) }); if (n !== g.qty) await audit(user, 'goods.count_diff', g.no, 'register ' + g.qty + ', counted ' + n, d);
      return n - g.qty;
    });
    notify(); send(res, 200, { diff });
  });
  // Art. 14(8): goods under appeal, a court case or a legal block may not be disposed of
  route('POST', '/api/goods/:id/hold', async ({ user, body, params, res }) => {
    needDuty(user, 'manager');
    await db.tx(async (d) => {
      const g = await mine(user, params[0], d, true); if (g.status !== 'stored') fail(409, 'goods_locked');
      const why = body.release ? '' : str(body.reason, 3, 200, 'need_reason');
      if (body.release) str(body.ref, 3, 100, 'need_ref');
      await d.run('UPDATE goods SET hold=? WHERE id=?', why, g.id); await log(d, g.id, user, body.release ? 'release' : 'hold', { ref: opt(body.ref, 100), note: why }); await audit(user, body.release ? 'goods.release' : 'goods.hold', g.no, why || body.ref, d);
    });
    notify(); send(res, 200, { ok: true });
  });
  // Art. 4(2), 4(4)-(9) and manual 3.2, 3.3
  route('POST', '/api/goods/:id/dispose', async ({ user, body, params, res }) => {
    needDuty(user, 'manager'); const kind = KINDS.includes(body.kind) ? body.kind : fail(400, 'bad_input'), hol = await holidays();
    const id = await db.tx(async (d) => {
      const g = await mine(user, params[0], d, true); if (g.status !== 'stored') fail(409, 'goods_locked');
      if (g.hold && kind !== 'return') fail(409, 'on_hold'); if (g.src === 'seized' && !g.decision_ref && kind !== 'return') fail(409, 'need_decision');
      if (kind === 'nbe' && !['currency', 'precious'].includes(g.grp)) fail(400, 'nbe_only');
      const to = kind === 'destroy' ? opt(body.to, 100) : str(kind === 'nbe' ? body.to || 'National Bank of Ethiopia' : body.to, 2, 100, 'need_receiver'), ref = str(body.ref, 2, 100, 'need_ref');
      const amount = cash(body.amount), witness = opt(body.witness, 160), note = opt(body.note, 300);
      if (kind === 'soe' && amount < 1) fail(400, 'bad_price'); if (kind === 'destroy' && witness.length < 3) fail(400, 'need_witness');
      const due = kind === 'soe' ? R.deadline(now(), 10, hol) : 0; // 12(6)
      const q = (await d.run('INSERT INTO disposals(goods_id,org_id,kind,to_name,ref,amount,witness,note,due_at,created_at,created_by) VALUES(?,?,?,?,?,?,?,?,?,?,?) RETURNING id', g.id, g.org_id, kind, to, ref, amount, witness, note, due, now(), user.name)).rows[0].id;
      await setGoods(d, g.id, user, 'moving', 'decide', { ref, note: kind + (to ? ' → ' + to : '') }); await audit(user, 'goods.dispose', g.no, kind + ' ' + ref, d); return q;
    });
    notify(); send(res, 200, { id });
  });
  route('POST', '/api/disposals/:id/:act', async ({ user, body, params, res }) => {
    const act = params[1]; if (!['done', 'cancel'].includes(act)) fail(404, 'not_found'); needDuty(user, ...(act === 'done' ? ['store'] : ['manager']));
    await db.tx(async (d) => {
      const q0 = await d.get('SELECT * FROM disposals WHERE id=?', Number(params[0]) || 0); if (!q0) fail(404, 'not_found');
      const g = await mine(user, q0.goods_id, d, true), q = await d.get('SELECT * FROM disposals WHERE id=? FOR UPDATE', q0.id); if (q.status !== 'open') fail(409, 'bad_state');
      if (act === 'cancel') { await d.run("UPDATE disposals SET status='cancelled',done_at=? WHERE id=?", now(), q.id); await setGoods(d, g.id, user, 'stored', 'back', { ref: q.ref }); }
      else {
        const rec = str(body.receiver, 2, 80, q.kind === 'destroy' ? 'need_witness' : 'need_receiver'), plate = opt(body.plate, 30);
        await d.run("UPDATE disposals SET status='done',done_at=?,receiver=?,plate=?,note=? WHERE id=?", now(), rec, plate, opt(body.note, 300) || q.note, q.id);
        await setGoods(d, g.id, user, 'out', 'out', { as: q.kind, value: q.amount || g.market || g.cif, qty: g.qty, ref: q.ref, note: rec + (plate ? ' · ' + plate : '') });
      }
      await audit(user, 'disposal.' + act, g.no, q.kind, d);
    });
    notify(); send(res, 200, { ok: true });
  });
  // 12(7): a state enterprise that does not pay and collect in 10 working days loses the transfer
  async function expireTransfers() {
    let n = 0;
    for (const { id } of await db.all("SELECT id FROM disposals WHERE status='open' AND kind='soe' AND due_at>0 AND due_at<=?", now())) await db.tx(async (d) => {
      const q0 = await d.get('SELECT goods_id FROM disposals WHERE id=?', id); await d.get('SELECT id FROM goods WHERE id=? FOR UPDATE', q0.goods_id);
      const q = await d.get('SELECT * FROM disposals WHERE id=? FOR UPDATE', id); if (q.status !== 'open') return;
      await d.run("UPDATE disposals SET status='cancelled',done_at=?,note='Not paid and collected within 10 working days' WHERE id=?", now(), id); await setGoods(d, q.goods_id, null, 'stored', 'back', { ref: q.ref, note: '10 working days passed' }); n++;
    });
    return n;
  }

  // Form 05: what left the warehouse, by goods group and method; plus the stock that is left
  async function report(orgId, from, to) {
    const w = orgId ? ' AND org_id=' + Number(orgId) : '';
    const [rows, stock, inn] = await Promise.all([
      db.all('SELECT grp, closed_as, COUNT(*) n, COALESCE(SUM(closed_value),0) v FROM goods WHERE status=\'out\' AND closed_at>=? AND closed_at<=?' + w + ' GROUP BY 1,2 ORDER BY 1,2', from, to),
      db.all("SELECT grp, COUNT(*) n, COUNT(*) FILTER (WHERE hold<>'') held, MIN(created_at) oldest FROM goods WHERE status<>'out'" + w + ' GROUP BY 1 ORDER BY 1'),
      db.get('SELECT COUNT(*) n FROM goods WHERE created_at>=? AND created_at<=?' + w, from, to),
    ]);
    return { from, to, out: rows, stock, received: inn.n };
  }
  route('GET', '/api/report', async ({ user, url, res }) => {
    need(user, 'branch', 'admin'); const q = url.searchParams, to = Number(q.get('to')) || now(), from = Number(q.get('from')) || to - 30 * R.DAY;
    send(res, 200, await report(user.role === 'admin' ? Number(q.get('org')) || 0 : user.org_id, from, to));
  });
  const esc = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
  route('GET', '/api/goods.csv', async ({ user, res }) => { // includes the columns of form 07 for vehicles
    need(user, 'branch', 'admin');
    const rows = user.role === 'admin' ? await db.all(SQL + ' ORDER BY g.id') : await db.all(SQL + ' WHERE g.org_id=? ORDER BY g.id', user.org_id), sp = R.SPEC;
    const head = ['Item code', 'Branch', 'Goods', 'Group', 'Source', 'Decision ref', 'Owner', 'Quantity', 'Unit', 'Condition', ...sp, 'CIF', 'Duty and tax', 'FOB', 'Market price', 'Warehouse', 'Shelf', 'Received', 'Legal hold', 'Status', 'Disposed by', 'Disposal value', 'Disposed on'];
    const day = (t) => (t ? R.ymd(R.dayNo(t)) : '');
    const csv = [head.map(esc).join(',')].concat(rows.map((g) => { const s = JSON.parse(g.spec || '{}'); return [g.no, g.org_name, g.title, g.grp, g.src, g.decision_ref, g.owner_name, g.qty, g.unit, g.condition, ...sp.map((k) => s[k]), g.cif, g.dutytax, g.fob, g.market, g.warehouse, g.shelf, day(g.created_at), g.hold, g.status, g.closed_as, g.closed_value, day(g.closed_at)].map(esc).join(','); })).join('\n');
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="chereta-warehouse.csv"', 'Cache-Control': 'no-store' }); res.end('\ufeff' + csv);
  });

  return { readGoods, insertGoods, setGoods, listGoods, listDisposals, expireTransfers, goodsLog: log };
};
