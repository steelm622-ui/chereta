'use strict';
// Lost phone and no other administrator? Turn off two-step sign-in for one account (run on the server):
//   DATABASE_URL=postgres://... node scripts/reset-2fa.js <username>
const { createDb } = require('../server/db');
const name = process.argv[2];
if (!name) { console.error('Usage: node scripts/reset-2fa.js <username>'); process.exit(1); }
(async () => {
  const db = createDb(); await db.migrate();
  const r = await db.run("UPDATE users SET totp_on=0,totp_secret='',totp_last=0 WHERE lower(username)=lower(?) RETURNING id", name);
  if (!r.rows.length) { console.error('No such user'); process.exitCode = 1; } else { await db.run('DELETE FROM sessions WHERE user_id=?', r.rows[0].id); console.log('Two-step sign-in reset for ' + name); }
  await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
