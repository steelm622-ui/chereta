# Chereta: customs auctions

Ethiopian customs auction platform for bidders, customs branches (and partner organizations) and Commission administrators.

- **Frontend:** React 19: public site `/`, branch workspace `/branch`, admin console `/admin`. Built with esbuild
- **Backend:** Node.js 22 (plain `http` server, no framework), JSON API under `/api`, live updates over Server-Sent Events
- **Database:** PostgreSQL 14+ (`pg` is the only server dependency)

## Run it

### With Docker (easiest)
```
cp .env.example .env        # set POSTGRES_PASSWORD, and ADMIN_PASSWORD if you want to choose it
docker compose up -d --build
```
Open http://localhost:3000 (branches: `/branch`, administrators: `/admin`).
By default the app listens on `127.0.0.1` only. For a public server use HTTPS (next section); `APP_BIND=0.0.0.0` in `.env` opens the plain HTTP port.
If `ADMIN_PASSWORD` is empty, the generated administrator password is printed once in the log: `docker compose logs app`. It must be changed at first sign-in.

### Going live with HTTPS
```
# in .env: DOMAIN=chereta.example.gov.et   COOKIE_SECURE=1
docker compose --profile https up -d --build
```
Caddy gets and renews the certificate by itself (ports 80 and 443 must reach the machine, and the domain's DNS must point to it).

### Backups (do this before the first real sale)
```
./scripts/backup.sh                       # writes backups/chereta-DATE.sql.gz, keeps the newest 30
./scripts/restore.sh backups/FILE.sql.gz  # replaces all data after you type YES
```
Schedule `backup.sh` daily (cron) and copy the files to another machine. Test one restore on a spare machine before you rely on it.

### Without Docker
```
npm install
export DATABASE_URL=postgres://user:password@localhost:5432/chereta   # the database must exist
npm run build
npm start
```
Tables are created automatically at start (`npm run db:migrate` does it on its own).

### Development
```
npm run dev     # rebuilds the React apps on change and restarts the server on server changes
```

## Settings (environment variables)

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (required) |
| `DATABASE_SSL=1` | Use TLS to the database (managed Postgres). `DATABASE_SSL_STRICT=1` also verifies the certificate |
| `PG_POOL_MAX` | Max database connections (default 10) |
| `PORT` | HTTP port (default 3000) |
| `COOKIE_SECURE=1` | Set when served over HTTPS (secure cookies, HSTS). Put the app behind an HTTPS proxy |
| `TRUST_PROXY=1` | Read the visitor address from your HTTPS proxy (default: on when `COOKIE_SECURE=1`) |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | First-start administrator. Empty password = generated and logged |

Money rules, deadlines, fees and contact details are edited in the admin console under **Settings**.

## Tests
`TEST_DATABASE_URL=postgres://user@localhost:5432/chereta_test npm test`
**Warning:** the test drops and recreates the `public` schema of that database. Use a throwaway database.
They cover the legal calendar and price rounds, bidding races, sealed and live sales, defaults and bans, extensions, release to the importer, the warehouse, staff duties, permissions and CSRF.

## Layout
```
server/    rules.js (the directive as code), server.js (routes), warehouse.js (goods register), db.js (pool, transactions), schema.sql, migrate.js, test/
client/    build.mjs, public/ (html, css, icons), src/app (public), src/branch (branch workspace), src/admin (console), src/shared
scripts/   backup.sh, restore.sh, reset-2fa.js, dev.mjs
```
## Notes
- Cancelling a lot in the admin console now also marks approved bid securities as refund due (previously they were left stuck).
- The Amharic text should be reviewed by a customs officer who is a native speaker.
- Browsers: current Chrome, Edge, Firefox and Safari 15+.
