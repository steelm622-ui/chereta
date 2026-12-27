// Development: rebuilds the React apps on change and runs the server (restarted when server files change).
//   DATABASE_URL=postgres://... npm run dev      then open http://localhost:3000
import { spawn } from 'node:child_process';
const run = (args) => spawn(process.execPath, args, { stdio: 'inherit', env: process.env });
const build = run(['client/build.mjs', '--watch']);
const server = run(['--watch', '--watch-path=server', 'server/server.js']);
const stop = () => { build.kill(); server.kill(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
