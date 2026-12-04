// Turns the JSON files in content/ into real HTML pages in pages/.
// Vite then bundles those pages into dist/. Run with: node scripts/generate.mjs
// You never edit pages/ by hand: edit content/*.json and rebuild.

import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'pages');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const site = read('content/site.json');
const topics = read('content/topics.json');
const images = read('content/images.json');
const guides = Object.fromEntries(
  readdirSync(join(ROOT, 'content/guides'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const g = read(`content/guides/${f}`);
      return [g.slug, g];
    }),
);
const LANGS = ['en', 'pl'];
const HOME_SLIDES = ['group', 'pkin', 'steps', 'ebus', 'bench'];

// ---------- small helpers ----------
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const prefix = (lang) => site[lang].prefix; // '' or '/pl'
const url = (lang, path) => `${prefix(lang)}${path}`; // path always starts with '/'
const abs = (path) => site.domain + path;
const fmtDate = (iso, lang) =>
  new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
const topicBySlug = Object.fromEntries(topics.map((t) => [t.slug, t]));
const hostOf = (u) => new URL(u).hostname.replace(/^www\./, '');

const ICONS = {
  id: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M9 11h6M12 8v6"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14"/><circle cx="12" cy="17" r=".6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
};
const icon = (k, size = 24) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

function picture(name, lang, { cls = '', eager = false, sizes = '(max-width: 860px) 100vw, 560px' } = {}) {
  const im = images[name];
  return `<img class="${cls}" src="/img/${name}-1600.webp" srcset="/img/${name}-800.webp 800w, /img/${name}-1600.webp 1600w" sizes="${sizes}" width="${im.w}" height="${im.h}" alt="${esc(im[lang])}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

// ---------- page shell ----------
function layout({ lang, path, title, description, active = '', body, jsonld = [], ogImage = 'group' }) {
  const t = site[lang];
  const other = lang === 'en' ? 'pl' : 'en';
  const self = abs(url(lang, path));
  const tabs = site.nav
    .map((slug) => {
      const tp = topicBySlug[slug];
      const cur = slug === active ? ' aria-current="page"' : '';
      return `<li><a href="${url(lang, `/${slug}/`)}"${cur}>${esc(tp[lang].name)}</a></li>`;
    })
    .join('');
  const ld = jsonld.map((o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n');
  const isHome = path === '/';
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#ffffff">
<link rel="canonical" href="${self}">
<link rel="alternate" hreflang="en" href="${abs(url('en', path))}">
<link rel="alternate" hreflang="pl" href="${abs(url('pl', path))}">
<link rel="alternate" hreflang="x-default" href="${abs(url('en', path))}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="${isHome ? 'website' : 'article'}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${self}">
<meta property="og:locale" content="${t.locale}">
<meta property="og:image" content="${site.domain}/img/${ogImage}-1600.webp">
<meta name="twitter:card" content="summary_large_image">
${ld}
<script type="module" src="/src/main.js"></script>
</head>
<body>
<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="top">
  <div class="wrap bar">
    <a class="brand" href="${url(lang, '/')}"><span class="logo" aria-hidden="true">W</span><span>${esc(site.name)}</span></a>
    <button class="menu-btn" type="button" popovertarget="menu" aria-label="${esc(t.menu)}">${icon('menu')}<span>${esc(t.menu)}</span></button>
    <nav id="menu" class="tabs" popover aria-label="${esc(t.menu)}">
      <ul>${tabs}</ul>
      <a class="lang" href="${url(other, path)}" hreflang="${other}" lang="${other}">${esc(t.switchLabel)}</a>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <p class="foot-brand"><span class="logo" aria-hidden="true">W</span>${esc(site.name)}</p>
      <p>${esc(t.disclaimer)}</p>
    </div>
    <ul class="foot-links">${tabs}<li><a href="${url(other, path)}" hreflang="${other}" lang="${other}">${esc(t.switchLabel)}</a></li></ul>
  </div>
  <div class="wrap foot-bottom"><p>${esc(site.name)} ${esc(t.by)} TRUST777</p></div>
</footer>
</body>
</html>
`;
}

const crumbs = (lang, items) =>
  `<nav class="crumbs" aria-label="Breadcrumb"><ol>${items
    .map(([label, href], i) => (i < items.length - 1 ? `<li><a href="${href}">${esc(label)}</a></li>` : `<li aria-current="page">${esc(label)}</li>`))
    .join('')}</ol></nav>`;

const crumbsLd = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(href) })),
});

const checked = (lang, iso) =>
  `<p class="checked">${icon('check', 18)}<span>${esc(site[lang].lastChecked)}: <time datetime="${iso}">${fmtDate(iso, lang)}</time></span></p>`;

const officialLinks = (links) =>
  `<ul class="official">${links
    .map((l) => `<li><a href="${l.url}" rel="noopener" target="_blank"><strong>${esc(l.title)}</strong><span>${esc(l.site)}</span>${icon('ext', 18)}</a></li>`)
    .join('')}</ul>`;

function guideCard(slug, lang) {
  const g = guides[slug];
  const d = g[lang];
  return `<li class="gcard"><a href="${url(lang, `/guides/${slug}/`)}">
    <div class="gimg">${picture(g.image, lang, { sizes: '(max-width: 640px) 100vw, 380px' })}</div>
    <div class="gbody"><span class="tag">${esc(topicBySlug[g.topic][lang].name)}</span><h3>${esc(d.h1)}</h3><p>${esc(d.summary)}</p><span class="more">${esc(site[lang].readGuide)} ${icon('arrow', 18)}</span></div>
  </a></li>`;
}

// ---------- pages ----------
function home(lang) {
  const t = site[lang];
  const slides = HOME_SLIDES.map((n, i) => picture(n, lang, { cls: `slide${i === 0 ? ' on' : ''}`, eager: i === 0 })).join('');
  const dots = HOME_SLIDES.map((_, i) => `<button class="dot${i === 0 ? ' on' : ''}" type="button" aria-label="${lang === 'pl' ? 'Pokaż zdjęcie' : 'Show photo'} ${i + 1}"></button>`).join('');
  const tiles = topics
    .map((tp, i) => `<li><a class="tile" href="${url(lang, `/${tp.slug}/`)}"><span class="ic ic${i % 2}">${icon(tp.icon, 26)}</span><span class="tile-text"><strong>${esc(tp[lang].name)}</strong><span>${esc(tp[lang].tagline)}</span></span></a></li>`)
    .join('');
  const body = `
<section class="hero"><div class="wrap hero-grid">
  <div>
    <h1>${t.heroTitle}</h1>
    <p class="lead">${esc(t.heroLead)}</p>
    <div class="btns"><a class="btn pri" href="#topics">${esc(t.start)}</a><a class="btn soft" href="#guides">${esc(t.guidesTitle)}</a></div>
  </div>
  <div class="slider" aria-roledescription="carousel" aria-label="${lang === 'pl' ? 'Zdjęcia z Warszawy' : 'Photos of student life in Warsaw'}">${slides}<div class="dots">${dots}<button class="pause" type="button" data-pause="${lang === 'pl' ? 'Zatrzymaj pokaz' : 'Pause slideshow'}" data-play="${lang === 'pl' ? 'Wznów pokaz' : 'Play slideshow'}" aria-label="${lang === 'pl' ? 'Zatrzymaj pokaz' : 'Pause slideshow'}"><span class="i-pause"></span></button></div></div>
</div></section>
<section class="sec compact" id="topics"><div class="wrap">
  <h2>${esc(t.topicsTitle)}</h2>
  <ul class="tiles">${tiles}</ul>
</div></section>
<section class="sec compact tint" id="guides"><div class="wrap">
  <h2>${esc(t.guidesTitle)}</h2>
  <ul class="gcards swipe">${Object.keys(guides).map((s) => guideCard(s, lang)).join('')}</ul>
</div></section>
<section class="sec compact" id="how"><div class="wrap">
  <h2>${esc(t.howTitle)}</h2>
  <ul class="promise">${[1, 2, 3].map((n) => `<li>${icon('check', 22)}<span><strong>${esc(t[`how${n}t`])}.</strong> ${esc(t[`how${n}`])}</span></li>`).join('')}</ul>
  ${checked(lang, site.lastChecked)}
</div></section>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, url: abs(url(lang, '/')), inLanguage: lang, publisher: { '@type': 'Organization', name: 'TRUST777' } },
  ];
  return layout({ lang, path: '/', title: t.homeTitle, description: t.homeDescription, body, jsonld });
}

function hub(tp, lang) {
  const t = site[lang];
  const d = tp[lang];
  const path = `/${tp.slug}/`;
  const trail = [[t.home, url(lang, '/')], [d.name, url(lang, path)]];
  const guideList = tp.guides.length
    ? `<h2>${esc(t.guidesTitle)}</h2><ul class="gcards">${tp.guides.map((s) => guideCard(s, lang)).join('')}</ul>`
    : '';
  const body = `
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<span class="kicker">${icon(tp.icon, 20)}${esc(d.name)}</span><h1>${esc(d.title)}</h1><p class="lead">${esc(d.intro)}</p>${checked(lang, site.lastChecked)}</div>
  <div class="head-img">${picture(tp.image, lang, { eager: true })}</div>
</div></section>
<section class="sec"><div class="wrap">
  ${guideList}
  <h2>${esc(t.officialLinks)}</h2>
  ${officialLinks(d.links)}
</div></section>`;
  return layout({ lang, path, title: `${d.title} | ${site.name}`, description: d.description, active: tp.slug, body, jsonld: [crumbsLd(trail)], ogImage: tp.image });
}

function guide(g, lang) {
  const t = site[lang];
  const d = g[lang];
  const tp = topicBySlug[g.topic];
  const path = `/guides/${g.slug}/`;
  const trail = [[t.home, url(lang, '/')], [tp[lang].name, url(lang, `/${tp.slug}/`)], [d.short, url(lang, path)]];
  const srcIds = Object.keys(g.sources);
  const srcNum = (id) => srcIds.indexOf(id) + 1;
  const cite = (ids) => ids.map((id) => `<a class="cite" href="#src-${id}" aria-label="${esc(t.source)} ${srcNum(id)}">[${srcNum(id)}]</a>`).join('');
  const body = `
<article>
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<h1>${esc(d.h1)}</h1><p class="lead">${esc(d.summary)}</p>${checked(lang, g.lastChecked)}</div>
  <div class="head-img">${picture(g.image, lang, { eager: true })}</div>
</div></section>
<div class="wrap guide-grid">
  <div class="guide-main">
    <section class="glance" aria-labelledby="glance-h"><h2 id="glance-h">${esc(t.atAGlance)}</h2>
      <dl>${d.glance.map(([k, v, s]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)} ${cite([s])}</dd></div>`).join('')}</dl>
    </section>
    <p class="who">${icon('info', 22)}<span>${esc(d.who)}</span></p>
    <h2>${esc(t.stepsTitle)}</h2>
    <ol class="gsteps">${d.steps.map((s, i) => `<li><span class="num" aria-hidden="true">${i + 1}</span><div><h3>${esc(s.title)}</h3><div class="sbody">${s.body.includes('<ul') || s.body.includes('<p') ? s.body : `<p>${s.body}</p>`}<p class="cites">${cite(s.src)}</p></div></div></li>`).join('')}</ol>
    <div class="stepnav" hidden data-of="${esc(t.stepOf)}" data-all="${esc(t.stepAll)}" data-one="${esc(t.stepOne)}">
      <div class="stepbar"><span></span></div>
      <div class="stepbtns"><button type="button" class="btn soft step-back">${esc(t.stepBack)}</button><span class="step-count" aria-live="polite"></span><button type="button" class="btn pri step-next">${esc(t.stepNext)}</button></div>
      <p class="step-done" hidden>${esc(t.stepDone)}</p>
      <button type="button" class="step-mode"></button>
    </div>
    <ul class="tips">${d.tips.map((x) => `<li>${icon('check', 20)}<span>${esc(x)}</span></li>`).join('')}</ul>
    <section class="sources" aria-labelledby="src-h"><h2 id="src-h">${esc(t.sourcesTitle)}</h2>
      <ol>${srcIds.map((id) => `<li id="src-${id}"><a href="${g.sources[id].url}" rel="noopener" target="_blank">${esc(g.sources[id].name)}</a> <span>${esc(hostOf(g.sources[id].url))}</span></li>`).join('')}</ol>
      ${checked(lang, g.lastChecked)}
    </section>
  </div>
  <aside class="guide-side">
    <h2>${esc(t.related)}</h2>
    <ul class="related">${g.related.filter((s) => guides[s]).map((s) => `<li><a href="${url(lang, `/guides/${s}/`)}">${esc(guides[s][lang].short)} ${icon('arrow', 18)}</a></li>`).join('')}</ul>
  </aside>
</div>
</article>`;
  const jsonld = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: d.h1,
      description: d.description,
      inLanguage: lang,
      dateModified: g.lastChecked,
      image: `${site.domain}/img/${g.image}-1600.webp`,
      mainEntityOfPage: abs(url(lang, path)),
      author: { '@type': 'Organization', name: 'TRUST777' },
      publisher: { '@type': 'Organization', name: 'TRUST777' },
      citation: srcIds.map((id) => g.sources[id].url),
    },
    crumbsLd(trail),
  ];
  return layout({ lang, path, title: `${d.title} | ${site.name}`, description: d.description, active: tp.slug, body, jsonld, ogImage: g.image });
}

function notFound(lang) {
  const t = site[lang];
  const body = `<section class="sec nf"><div class="wrap"><h1>${esc(t.notFoundTitle)}</h1><p class="lead">${esc(t.notFoundText)}</p><p><a class="btn pri" href="${url(lang, '/')}">${esc(t.backHome)}</a></p>
  <ul class="cards small">${topics.map((tp, i) => `<li class="card"><div class="ic ic${i % 2}">${icon(tp.icon, 26)}</div><h3><a href="${url(lang, `/${tp.slug}/`)}">${esc(tp[lang].name)}</a></h3></li>`).join('')}</ul></div></section>`;
  return layout({ lang, path: '/404.html', title: `${t.notFoundTitle} | ${site.name}`, description: t.notFoundText, body })
    .replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"');
}

// ---------- write everything ----------
rmSync(OUT, { recursive: true, force: true });
const written = [];
function write(lang, path, html) {
  // '/' -> index.html, '/x/' -> x/index.html, '/404.html' -> 404.html
  const rel = (prefix(lang) + (path.endsWith('/') ? `${path}index.html` : path)).replace(/^\//, '');
  const file = join(OUT, rel);
  mkdirSync(dirname(file), { recursive: true });
  // Pages live deeper than src/, so point the script tag at the real file.
  writeFileSync(file, html.replace('src="/src/main.js"', `src="${relative(dirname(file), join(ROOT, 'src/main.js')).replaceAll('\\', '/')}"`));
  written.push(rel);
}
for (const lang of LANGS) {
  write(lang, '/', home(lang));
  for (const tp of topics) write(lang, `/${tp.slug}/`, hub(tp, lang));
  for (const g of Object.values(guides)) write(lang, `/guides/${g.slug}/`, guide(g, lang));
  write(lang, '/404.html', notFound(lang));
}
console.log(`generate: wrote ${written.length} pages to pages/`);
