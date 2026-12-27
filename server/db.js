'use strict';
/*
  PostgreSQL access for Chereta (node-postgres).
  SQL in the app is written with "?" placeholders; they are turned into $1, $2 ... here.
  Every handle has get (one row), all (rows) and run (rowCount + rows). db.tx(fn) runs fn inside one
  transaction on one connection and passes it a handle bound to that connection.
*/
const fs = require('node:fs');
const path = require('node:path');
const { Pool, types } = require('pg');

// BIGINT (20) and NUMERIC (1700, e.g. SUM/AVG) come back as strings by default. Every value we store
// (epoch milliseconds, whole ETB) is far below 2^53, so plain numbers are safe and simpler.
types.setTypeParser(20, Number);
types.setTypeParser(1700, Number);

const toPg = (sql) => { let i = 0; return sql.replace(/\?/g, () => '$' + (++i)); };

function handle(exec) {
  return {
    async all(sql, ...p) { return (await exec(toPg(sql), p)).rows; },
    async get(sql, ...p) { return (await exec(toPg(sql), p)).rows[0]; },
    async run(sql, ...p) { const r = await exec(toPg(sql), p); return { rowCount: r.rowCount, rows: r.rows }; },
  };
}

function createDb(opts = {}) {
  const owns = !opts.pool;
  const connectionString = opts.connectionString || process.env.DATABASE_URL;
  if (owns && !connectionString) throw new Error('DATABASE_URL is not set. Example: postgres://chereta:secret@localhost:5432/chereta');
  const ssl = opts.ssl !== undefined ? opts.ssl : (process.env.DATABASE_SSL === '1' ? { rejectUnauthorized: process.env.DATABASE_SSL_STRICT === '1' } : undefined);
  const pool = opts.pool || new Pool({ connectionString, ssl, max: Number(process.env.PG_POOL_MAX) || 10, idleTimeoutMillis: 30000 });
  pool.on('error', (e) => console.error('postgres pool error:', e.message));
  const base = handle((sql, p) => pool.query(sql, p));
  const db = Object.assign({ pool }, base, {
    async tx(fn) {
      const c = await pool.connect();
      let broken = false;
      try {
        await c.query('BEGIN');
        const r = await fn(handle((sql, p) => c.query(sql, p)));
        await c.query('COMMIT');
        return r;
      } catch (e) {
        try { await c.query('ROLLBACK'); } catch (_) { broken = true; }
        throw e;
      } finally { c.release(broken || undefined); }
    },
    // Creates tables and indexes (idempotent). An advisory lock keeps two starting instances from racing.
    async migrate() {
      const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      const c = await pool.connect();
      try {
        await c.query('SELECT pg_advisory_lock(727001)');
        try { await c.query(sql); } finally { await c.query('SELECT pg_advisory_unlock(727001)'); }
      } finally { c.release(); }
    },
    async close() { if (owns) await pool.end(); },
  });
  return db;
}

module.exports = { createDb, toPg };
