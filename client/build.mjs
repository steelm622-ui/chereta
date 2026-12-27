// Builds the three React apps (public site, branch workspace, admin console) with esbuild.
//   node client/build.mjs            production build into client/dist
//   node client/build.mjs --watch    rebuild on change (development)
//   DIST_DIR=/some/dir node client/build.mjs   build somewhere else than client/dist
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const dist = process.env.DIST_DIR ? path.resolve(process.env.DIST_DIR) : path.join(root, 'dist');
const watch = process.argv.includes('--watch');

function copyStatic() {
  fs.mkdirSync(dist, { recursive: true });
  fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
}

fs.rmSync(dist, { recursive: true, force: true });
copyStatic();

const options = {
  entryPoints: Object.fromEntries(Object.entries({ app: 'src/app/main.jsx', admin: 'src/admin/main.jsx', branch: 'src/branch/main.jsx' })
    .map(([k, v]) => [k, path.join(root, v)]).filter(([, v]) => fs.existsSync(v))), // skips an app that is not written yet
  outdir: path.join(dist, 'assets'),
  bundle: true,
  format: 'esm',
  target: ['es2020', 'chrome90', 'safari15', 'firefox90'],
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  define: { 'process.env.NODE_ENV': JSON.stringify(watch ? 'development' : 'production') },
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  let t = null;
  fs.watch(path.join(root, 'public'), { recursive: true }, () => { clearTimeout(t); t = setTimeout(copyStatic, 100); });
  console.log('Watching client/src and client/public ...');
} else {
  await esbuild.build(options);
}
