'use strict';
// Time-based one-time passwords (RFC 6238) for staff sign-in. No dependencies.
const crypto = require('node:crypto');
const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32 = (buf) => { let bits = 0, v = 0, o = ''; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5) { o += A[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) o += A[(v << (5 - bits)) & 31]; return o; };
const unb32 = (s) => { let bits = 0, v = 0; const out = []; for (const c of String(s).replace(/[\s=-]/g, '').toUpperCase()) { const i = A.indexOf(c); if (i < 0) throw new Error('bad_base32'); v = (v << 5) | i; bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); };
const newSecret = () => b32(crypto.randomBytes(20));
const hotp = (secret, counter) => {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', unb32(secret)).update(c).digest(), o = h[19] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
};
const STEP = 30000;
// Returns the accepted time step (a number) or 0. `last` is the last step already used (blocks replay).
function verify(secret, code, nowMs, last = 0) {
  const c = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(c)) return 0;
  const t = Math.floor(nowMs / STEP);
  for (const d of [0, -1, 1]) { const s = t + d; if (s <= last) continue; const want = Buffer.from(hotp(secret, s)); if (crypto.timingSafeEqual(want, Buffer.from(c))) return s; }
  return 0;
}
const uri = (secret, account, issuer) => 'otpauth://totp/' + encodeURIComponent(issuer + ':' + account) + '?secret=' + secret + '&issuer=' + encodeURIComponent(issuer) + '&algorithm=SHA1&digits=6&period=30';
module.exports = { newSecret, verify, uri, hotp, b32, unb32 };
