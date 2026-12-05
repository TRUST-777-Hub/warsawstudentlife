// Writes dist/sitemap.xml after the build, so Google and Bing can find every page.
// Each English page is linked to its Polish twin (hreflang), and the other way round.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
const { domain } = JSON.parse(readFileSync(join(ROOT, 'content/site.json'), 'utf8'));

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : e.name === 'index.html' ? [join(dir, e.name)] : [],
  );

// Collect the English paths ('/', '/health/', '/guides/nfz/' ...) that also exist in Polish.
const paths = walk(DIST)
  .map((f) => '/' + relative(DIST, f).replace(/\\/g, '/').replace(/index\.html$/, ''))
  .filter((p) => !p.startsWith('/pl/') && p !== '/admin/') // the private approval page stays out of Google
  .sort();

const today = new Date().toISOString().slice(0, 10);
const entry = (loc, en, pl) => `  <url>
    <loc>${loc}</loc>
    <lastmod>${today}</lastmod>
    <xhtml:link rel="alternate" hreflang="en" href="${en}"/>
    <xhtml:link rel="alternate" hreflang="pl" href="${pl}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${en}"/>
  </url>`;

const urls = paths.flatMap((p) => {
  const en = domain + p;
  const pl = domain + '/pl' + p;
  return [entry(en, en, pl), entry(pl, en, pl)];
});

writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`,
);
console.log(`sitemap: ${urls.length} URLs written to dist/sitemap.xml`);
