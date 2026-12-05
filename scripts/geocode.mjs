// Finds map coordinates (latitude, longitude) for every address in content/directories/.
// Run it on your own computer after adding new places:   node scripts/geocode.mjs
// It uses OpenStreetMap's free Nominatim service (max 1 request per second, as its rules ask)
// and saves the results in content/geo.json, so each address is looked up only once.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const GEO = join(ROOT, 'content/geo.json');
const geo = existsSync(GEO) ? JSON.parse(readFileSync(GEO, 'utf8')) : {};
const name = (n) => (typeof n === 'object' ? n.en : n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function lookup(q) {
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=pl&q=${encodeURIComponent(q)}`;
  const res = await fetch(u, { headers: { 'User-Agent': 'warsawstudentlife.com geocoder (hello@warsawstudentlife.com)', 'Accept-Language': 'en' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const [hit] = await res.json();
  return hit ? [Number(Number(hit.lat).toFixed(6)), Number(Number(hit.lon).toFixed(6))] : null;
}

let found = 0;
let missed = 0;
for (const f of readdirSync(join(ROOT, 'content/directories')).filter((x) => x.endsWith('.json'))) {
  const dir = JSON.parse(readFileSync(join(ROOT, 'content/directories', f), 'utf8'));
  const places = [...(dir.office ? [dir.office] : []), ...dir.items].filter((it) => it.address);
  for (const it of places) {
    const key = `${dir.id}:${name(it.name)}`;
    if (geo[key]) continue;
    const addr = it.address.includes('Warszaw') ? it.address : `${it.address}, Warszawa`;
    // Try the full address, then without flat numbers ("Krucza 6/14a" -> "Krucza 6").
    const tries = [addr, addr.replace(/(\d+[a-zA-Z]?)\/[\w-]+/, '$1'), `${name(it.name)}, Warszawa`];
    let pos = null;
    for (const q of tries) {
      try { pos = await lookup(q); } catch (e) { console.log(`  error: ${e.message}`); }
      await sleep(1100);
      if (pos) break;
    }
    if (pos) { geo[key] = pos; found += 1; console.log(`ok    ${key}`); }
    else { missed += 1; console.log(`MISS  ${key}  (${it.address})`); }
    writeFileSync(GEO, JSON.stringify(geo, null, 1) + '\n');
  }
}
console.log(`\ngeocode: ${found} new, ${missed} not found, ${Object.keys(geo).length} total in content/geo.json`);
