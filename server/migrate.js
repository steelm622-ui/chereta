'use strict';
// Creates or updates the database tables. Safe to run any time:  npm run db:migrate
const { createDb } = require('./db');
const db = createDb();
db.migrate().then(() => { console.log('Database is up to date.'); return db.close(); }).catch((e) => { console.error('Migration failed:', e.message); process.exit(1); });
