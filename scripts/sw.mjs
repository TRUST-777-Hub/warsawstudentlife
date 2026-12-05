// Writes dist/sw.js (the offline helper) after the build.
// It lists the pages to save on install (home, First 30 days, every guide, offline pages)
// and the CSS/JS files those pages use. VERSION changes whenever any of them changes,
// so phones get the new site after each deploy.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
// pages/sw-pages.json is written by generate.mjs (English paths; the Polish twins are added below).
const pages = JSON.parse(readFileSync(join(ROOT, 'pages/sw-pages.json'), 'utf8'));
const all = [...new Set([...pages, ...pages.map((p) => `/pl${p}`)])];

const fileOf = (p) => join(DIST, p.endsWith('/') ? `${p}index.html` : `${p}.html`); // '/offline' is served from offline.html
const assets = new Set();
const hash = createHash('sha256');
for (const p of all) {
  const f = fileOf(p);
  if (!existsSync(f)) throw new Error(`sw: missing ${f}`);
  const html = readFileSync(f, 'utf8');
  hash.update(html);
  for (const [, a] of html.matchAll(/(?:href|src)="(\/assets\/[^"]+\.(?:css|js))"/g)) assets.add(a);
}
const list = [...all, ...assets, '/manifest.webmanifest', '/favicon-192.png'];
const version = hash.digest('hex').slice(0, 10);
const src = readFileSync(join(ROOT, 'src/sw.js'), 'utf8')
  .replace("'__VERSION__'", JSON.stringify(version))
  .replace('__PRECACHE__', JSON.stringify(list));
writeFileSync(join(DIST, 'sw.js'), src);
console.log(`sw: ${list.length} files saved for offline (version ${version})`);
