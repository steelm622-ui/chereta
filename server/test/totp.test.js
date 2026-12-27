'use strict';
const test = require('node:test'); const assert = require('node:assert/strict');
const T = require('../totp');
test('RFC 6238 SHA-1 vectors', () => {
  const secret = T.b32(Buffer.from('12345678901234567890'));
  assert.equal(T.hotp(secret, Math.floor(59 / 30)), '287082');
  assert.equal(T.hotp(secret, Math.floor(1111111109 / 30)), '081804');
  assert.equal(T.hotp(secret, Math.floor(2000000000 / 30)), '279037');
});
test('verify accepts neighbours, rejects replay and junk', () => {
  const s = T.newSecret(), now = 1800000000000, step = Math.floor(now / 30000);
  const code = T.hotp(s, step);
  assert.equal(T.verify(s, code, now, 0), step);
  assert.equal(T.verify(s, code, now, step), 0);
  assert.equal(T.verify(s, T.hotp(s, step - 1), now, 0), step - 1);
  assert.equal(T.verify(s, T.hotp(s, step + 5), now, 0), 0);
  assert.equal(T.verify(s, 'abc', now, 0), 0);
});
