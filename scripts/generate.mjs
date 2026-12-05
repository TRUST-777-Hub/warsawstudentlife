// Turns the JSON files in content/ into real HTML pages in pages/.
// Vite then bundles those pages into dist/. Run with: node scripts/generate.mjs
// You never edit pages/ by hand: edit content/*.json and rebuild.

import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { TIP_TOPICS, DISTRICTS, ROOMS } from '../src/community.js'; // same lists as the server checks

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'pages');
const read = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const site = read('content/site.json');
const topics = read('content/topics.json');
const images = read('content/images.json');
const info = read('content/pages.json'); // About, Contact, Privacy
const plan = read('content/checklist.json'); // First 30 days
const answers = read('content/answers.json'); // Quick answers
const community = read('content/community.json'); // Tips, events, rent prices
const OG = existsSync(join(ROOT, 'public/og')) ? new Set(readdirSync(join(ROOT, 'public/og'))) : new Set();
const guides = Object.fromEntries(
  readdirSync(join(ROOT, 'content/guides'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const g = read(`content/guides/${f}`);
      return [g.slug, g];
    }),
);
const directories = Object.fromEntries(
  readdirSync(join(ROOT, 'content/directories'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const d = read(`content/directories/${f}`);
      return [d.id, d];
    }),
);
const LANGS = ['en', 'pl'];
// The logo mark (same file as public/favicon.svg), drawn inline so it is sharp at any size.
const MARK = (id, size) =>
  `<svg class="mark" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c8a5f"/><stop offset="1" stop-color="#0d5a3f"/></linearGradient></defs><path d="M32 3C19.3 3 9 13.1 9 25.7 9 43 32 61 32 61s23-18 23-35.3C55 13.1 44.7 3 32 3z" fill="url(#${id})"/><path d="M19 20l6 15 7-11 7 11 6-15" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="46" r="3.5" fill="#ffc928"/></svg>`;
const WORDMARK = '<span class="word"><b>Warsaw</b><small>Student Life</small></span>';
const HOME_SLIDES = ['group', 'oldtownpark', 'bikesnow', 'ebus', 'pkinwalk'];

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
const fmtNum = (n, lang) => new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'en-GB').format(n);
const fmtRating = (r, lang) => (lang === 'pl' ? Number(r).toFixed(1).replace('.', ',') : Number(r).toFixed(1));
const tr = (v, lang) => (v && typeof v === 'object' ? v[lang] : v);
const countFor = (tp) => (tp.directory ? directories[tp.directory].items.length : 0);
const fill = (s, tp) => String(s).replace('{n}', countFor(tp));
const mapsUrl = (name, address, placeId) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name}, ${address}`)}${placeId ? `&query_place_id=${placeId}` : ''}`;
const telHref = (p) => `tel:${p.replace(/[^+0-9]/g, '')}`;

const ICONS = {
  id: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/><path d="M9 11h6M12 8v6"/>',
  cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  uni: '<path d="M3 9.5L12 4l9 5.5"/><path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 20h18"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14"/><circle cx="12" cy="17" r=".6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path class="wave" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2.2"/><path d="M6 16c.6-1.5 1.7-2.2 3-2.2s2.4.7 3 2.2M14 10h4M14 13.5h3"/>',
  home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  doc: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
};
const icon = (k, size = 24) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;

function picture(name, lang, { cls = '', eager = false, sizes = '(max-width: 860px) 100vw, 560px' } = {}) {
  const im = images[name];
  return `<img class="${cls}" src="/img/${name}-1600.webp" srcset="/img/${name}-800.webp 800w, /img/${name}-1600.webp 1600w" sizes="${sizes}" width="${im.w}" height="${im.h}" alt="${esc(im[lang])}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
}

// ---------- AI chat assistant (every page) ----------
// The panel is plain HTML so it costs nothing until opened; src/main.js wires it up.
// Its texts travel as JSON (not executed, so it is allowed by the strict CSP).
const SPARK = (size) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path fill="currentColor" d="M12 2.5c.5 4.6 2.9 7 7.5 7.5-4.6.5-7 2.9-7.5 7.5-.5-4.6-2.9-7-7.5-7.5 4.6-.5 7-2.9 7.5-7.5z"/><path fill="currentColor" d="M19 15c.2 1.8 1.2 2.8 3 3-1.8.2-2.8 1.2-3 3-.2-1.8-1.2-2.8-3-3 1.8-.2 2.8-1.2 3-3z"/></svg>`;
function chatWidget(lang, active) {
  const c = site[lang].chat;
  const ideas = c.suggest[active] || c.suggest.default;
  const strings = { thinking: c.thinking, error: c.error, limit: c.limit, tooLong: c.tooLong, sources: c.sources, thanks: c.thanks, good: c.good, bad: c.bad, morning: c.morning, afternoon: c.afternoon, evening: c.evening, restart: c.restart };
  return `<button class="chat-fab" type="button" aria-controls="chat" aria-expanded="false">${SPARK(22)}<span><b>${esc(c.fabTitle)}</b><small>${esc(c.fabSub)}</small></span></button>
<section id="chat" class="chat" hidden aria-label="${esc(c.title)}" data-lang="${lang}">
  <header class="chat-head">
    <span class="chat-av">${SPARK(20)}</span>
    <div><b>${esc(c.title)}</b><small><i class="chat-dot"></i>${esc(c.status)}</small></div>
    <button class="chat-ico chat-new" type="button" aria-label="${esc(c.restart)}" title="${esc(c.restart)}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/></svg></button>
    <button class="chat-ico chat-close" type="button" aria-label="${esc(c.close)}" title="${esc(c.close)}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
  </header>
  <div class="chat-log" aria-live="polite">
    <div class="chat-hello">
      <span class="chat-av big">${SPARK(26)}</span>
      <h2 class="chat-greet">${esc(c.greet)}</h2>
      <p>${esc(c.intro)}</p>
      <p class="chat-start">${esc(c.start)}</p>
      <ul class="chat-ideas">${ideas.map((q) => `<li><button type="button">${esc(q)}</button></li>`).join('')}</ul>
    </div>
  </div>
  <form class="chat-form">
    <label class="vh" for="chat-q">${esc(c.placeholder)}</label>
    <textarea id="chat-q" rows="1" maxlength="600" placeholder="${esc(c.placeholder)}" enterkeyhint="send"></textarea>
    <button class="chat-send" type="submit" aria-label="${esc(c.send)}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg></button>
  </form>
  <p class="chat-foot">${esc(c.disclaimer)}</p>
  <script type="application/json" class="chat-i18n">${JSON.stringify(strings).replace(/</g, '\\u003c')}</script>
</section>`;
}

// Share card for WhatsApp, LinkedIn, Facebook: a designed 1200x630 image from public/og/ when one exists,
// otherwise the page photo. Cards are made by scripts/og-cards.py (run it after adding pages).
const ogKey = (lang, path) => `${lang}${path === '/' ? '-home' : path.replace(/\/$/, '').replace(/\//g, '-')}.jpg`;
function ogTags(lang, path, image, title) {
  const key = ogKey(lang, path);
  if (OG.has(key))
    return `<meta property="og:image" content="${site.domain}/og/${key}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="${esc(title)}">`;
  return `<meta property="og:image" content="${site.domain}/img/${image}-1600.webp">\n<meta property="og:image:alt" content="${esc(images[image]?.[lang] || title)}">`;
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
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon-96.png" type="image/png" sizes="96x96">
<link rel="icon" href="/favicon-192.png" type="image/png" sizes="192x192">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<meta name="apple-mobile-web-app-title" content="Warsaw Student">
<meta property="og:type" content="${isHome ? 'website' : 'article'}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${self}">
<meta property="og:locale" content="${t.locale}">
${ogTags(lang, path, ogImage, title)}
<meta name="twitter:card" content="summary_large_image">${site.analyticsToken ? `
<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${site.analyticsToken}"}'></script>` : ''}
${ld}
<script type="module" src="/src/main.js"></script>
</head>
<body>
<a class="skip" href="#main">${esc(t.skip)}</a>
<header class="top"><span class="top-photo" aria-hidden="true"></span>
  <div class="wrap bar">
    <a class="brand" href="${url(lang, '/')}" aria-label="${esc(site.name)}">${MARK('mk-h', 46)}${WORDMARK}</a>
    <button class="search-btn" type="button" aria-label="${esc(t.searchLabel)}" title="${esc(t.searchLabel)}" hidden>${icon('search', 22)}</button>
    <button class="menu-btn" type="button" popovertarget="menu" aria-label="${esc(t.menu)}">${icon('menu')}<span>${esc(t.menu)}</span></button>
    <nav id="menu" class="tabs" popover aria-label="${esc(t.menu)}">
      <ul>${tabs}</ul>
      <a class="lang" href="${url(other, path)}" hreflang="${other}" lang="${other}">${esc(t.switchLabel)}</a>
    </nav>
  </div>
</header>
<main id="main"${path.endsWith('.html') ? '' : ' data-pagefind-body'}>
${body}
</main>
<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <a class="brand foot-brand" href="${url(lang, '/')}" aria-label="${esc(site.name)}">${MARK('mk-f', 44)}${WORDMARK}</a>
      <p>${esc(t.footerText)}</p>
    </div>
    <ul class="foot-links">${tabs}<li><a href="${url(other, path)}" hreflang="${other}" lang="${other}">${esc(t.switchLabel)}</a></li></ul>
  </div>
  <div class="wrap foot-bottom"><p>&copy; ${new Date().getUTCFullYear()} TRUST777. ${esc(t.rights)}</p><button class="sound-toggle" type="button" aria-pressed="true" data-on="${esc(t.soundOn)}" data-off="${esc(t.soundOff)}" hidden>${icon('sound', 18)}<span>${esc(t.soundOn)}</span></button><div class="install" hidden><button class="btn soft sm install-btn" type="button" hidden>${icon('download', 18)}<span>${esc(t.install)}</span></button><p class="install-ios" hidden>${esc(t.installIos)}</p></div><ul class="foot-legal"><li><a href="${url(lang, `/${community.hub.slug}/`)}">${esc(community[lang].name)}</a></li><li><a href="${url(lang, `/${answers.slug}/`)}">${esc(answers[lang].name)}</a></li>${HAS_MAP ? `<li><a href="${url(lang, '/map/')}">${esc(t.map.name)}</a></li>` : ''}${info.pages.map((pg) => `<li><a href="${url(lang, `/${pg.slug}/`)}">${esc(pg[lang].name)}</a></li>`).join('')}</ul></div>
</footer>
<dialog class="sitesearch" aria-label="${esc(t.searchLabel)}" data-lang="${lang}" data-none="${esc(t.searchNone)}" data-hint="${esc(t.searchHint)}">
  <form class="search-form" method="dialog">${icon('search', 22)}<label class="vh" for="search-q">${esc(t.searchLabel)}</label><input id="search-q" type="search" autocomplete="off" placeholder="${esc(t.searchPlaceholder)}"><button class="search-close" type="button" aria-label="${esc(t.galleryClose)}">Esc</button></form>
  <p class="search-status" aria-live="polite">${esc(t.searchHint)}</p>
  <ul class="search-results"></ul>
</dialog>
${chatWidget(lang, active)}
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
    .map((tp, i) => `<li><a class="tile" href="${url(lang, `/${tp.slug}/`)}"><span class="ic ic${i % 2}">${icon(tp.icon, 26)}</span><span class="tile-text"><strong>${esc(tp[lang].name)}</strong><span>${esc(fill(tp[lang].tagline, tp))}</span></span></a></li>`)
    .join('');
  const body = `
<section class="hero"><div class="wrap hero-grid">
  <div>
    <h1>${t.heroTitle}</h1>
    <p class="lead">${esc(t.heroLead)}</p>
    <div class="btns"><a class="btn pri" href="${url(lang, `/${plan.slug}/`)}">${esc(t.start)}</a><a class="btn soft" href="#guides">${esc(t.guidesTitle)}</a></div>
  </div>
  <div class="slider" aria-roledescription="carousel" aria-label="${lang === 'pl' ? 'Zdjęcia z Warszawy' : 'Photos of student life in Warsaw'}">${slides}<div class="dots">${dots}<button class="pause" type="button" data-pause="${lang === 'pl' ? 'Zatrzymaj pokaz' : 'Pause slideshow'}" data-play="${lang === 'pl' ? 'Wznów pokaz' : 'Play slideshow'}" aria-label="${lang === 'pl' ? 'Zatrzymaj pokaz' : 'Pause slideshow'}"><span class="i-pause"></span></button></div></div>
</div></section>
<section class="sec compact" id="topics"><div class="wrap">
  <h2>${esc(t.topicsTitle)}</h2>
  <ul class="tiles">${tiles}</ul>
</div></section>
<section class="sec compact"><div class="wrap"><a class="plan-cta" href="${url(lang, `/${plan.slug}/`)}"><span class="ic ic1">${icon('check', 28)}</span><span><strong>${esc(plan[lang].title)}</strong><span>${esc(t.planCta)}</span></span>${icon('arrow', 22)}</a><a class="plan-cta cm-cta" href="${url(lang, `/${community.hub.slug}/`)}"><span class="ic ic1">${icon('user', 28)}</span><span><strong>${esc(community[lang].name)}</strong><span>${esc(community[lang].cta)}</span></span>${icon('arrow', 22)}</a><a class="plan-cta ans-cta" href="${url(lang, `/${answers.slug}/`)}"><span class="ic ic0">${icon('info', 28)}</span><span><strong>${esc(answers[lang].name)}</strong><span>${esc(answers[lang].cta)}</span></span>${icon('arrow', 22)}</a>${HAS_MAP ? `<a class="plan-cta map-cta" href="${url(lang, '/map/')}"><span class="ic ic0">${icon('map', 28)}</span><span><strong>${esc(t.map.title)}</strong><span>${esc(t.map.cta)}</span></span>${icon('arrow', 22)}</a>` : ''}</div></section>
<section class="sec compact tint" id="guides"><div class="wrap">
  <h2>${esc(t.guidesTitle)}</h2>
  <ul class="gcards swipe">${Object.keys(guides).map((s) => guideCard(s, lang)).join('')}</ul>
</div></section>`;
  const jsonld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, alternateName: ['WarsawStudentLife', 'warsawstudentlife.com'], url: abs(url(lang, '/')), inLanguage: lang, publisher: { '@type': 'Organization', name: 'TRUST777' } },
    { '@context': 'https://schema.org', '@type': 'Organization', name: site.name, url: abs('/'), logo: abs('/favicon-512.png') },
  ];
  return layout({ lang, path: '/', title: t.homeTitle, description: t.homeDescription, body, jsonld });
}

const dormCount = (key) => (key && directories.housing ? directories.housing.items.filter((i) => i.university === key).length : 0);

function entryCard(it, dir, lang) {
  const t = site[lang];
  const name = tr(it.name, lang);
  const type = dir.types[it.type][lang];
  const search = [tr(it.name, 'en'), tr(it.name, 'pl'), it.address, dir.types[it.type].en, dir.types[it.type].pl, it.who && it.who.en, it.who && it.who.pl, it.university && dir.universities[it.university].pl, it.focus && it.focus.en, it.focus && it.focus.pl, it.langs && it.langs.en, it.langs && it.langs.pl].filter(Boolean).join(' ').toLowerCase();
  const rows = [
    it.address ? `<p class="e-row">${icon('pin', 18)}<span>${esc(it.address)}</span></p>` : '',
    it.focus ? `<p class="e-row">${icon('cap', 18)}<span>${esc(it.focus[lang])}</span></p>` : '',
    it.who ? `<p class="e-row">${icon('user', 18)}<span>${esc(it.who[lang])}</span></p>` : '',
    it.why ? `<p class="e-why">${esc(it.why[lang])}</p>` : '',
    it.note ? `<p class="e-row e-note">${icon('info', 18)}<span>${esc(it.note[lang])}</span></p>` : '',
    it.hours ? `<p class="e-row">${icon('clock', 18)}<span>${esc(it.hours[lang])}</span></p>` : '',
    it.langs ? `<p class="e-row">${icon('user', 18)}<span>${esc(t.dirLangs)}: ${esc(it.langs[lang])}</span></p>` : '',
    it.time ? `<p class="e-row">${icon('clock', 18)}<span>${esc(t.dirAllow)}: ${esc(it.time[lang])}</span></p>` : '',
    dormCount(it.key) ? `<p class="e-row">${icon('home', 18)}<a href="${url(lang, '/housing/')}#list">${esc(t.dirDorms.replace('{n}', dormCount(it.key)))}</a></p>` : '',
  ].join('');
  const call = it.phone
    ? `<a class="btn soft sm" href="${telHref(it.phone)}">${icon('phone', 18)}<span>${esc(it.phone)}</span></a>`
    : `<span class="e-nophone">${esc(t.dirNoPhone)}</span>`;
  const actions = `<div class="e-actions">${it.address ? `<a class="btn pri sm" href="${mapsUrl(tr(it.name, 'en'), it.address, it.placeId)}" rel="noopener" target="_blank">${icon('pin', 18)}<span>${esc(t.dirMap)}</span></a>` : ''}${'phone' in it ? call : ''}${it.website ? `<a class="btn soft sm" href="${it.website}" rel="noopener" target="_blank">${icon('ext', 18)}<span>${esc(t.dirWebsite)}</span></a>` : ''}${it.profile ? `<a class="btn soft sm" href="${it.profile}" rel="noopener" target="_blank">${icon('ext', 18)}<span>${esc(t.dirProfile)}</span></a>` : ''}</div>`;
  return `<li class="entry" data-type="${it.type}" data-search="${esc(search)}">
    <div class="e-head"><span class="badge b-${it.type}">${esc(type)}</span><h3>${esc(name)}</h3>
    ${it.rating ? `<p class="rating">${icon('star', 18)}<strong>${fmtRating(it.rating, lang)}</strong><span>${fmtNum(it.reviews, lang)} ${esc(t.dirReviews)}</span></p>` : ''}</div>
    ${rows}${actions}</li>`;
}

function directory(dir, lang, { title, intro } = {}) {
  const t = site[lang];
  const types = Object.keys(dir.types).filter((k) => dir.items.some((i) => i.type === k));
  const chips = [`<button type="button" class="chip on" data-filter="all">${esc(t.dirAll)} <b>${dir.items.length}</b></button>`]
    .concat(types.map((k) => `<button type="button" class="chip" data-filter="${k}">${esc(dir.types[k][lang + 'Plural'])} <b>${dir.items.filter((i) => i.type === k).length}</b></button>`))
    .join('');
  return `<section class="dir" id="list" aria-labelledby="dir-h">
  <h2 id="dir-h">${esc(title || t.dirListTitle)}</h2>
  ${intro ? `<p class="sub">${esc(intro)}</p>` : ''}
  <div class="dir-tools" hidden>
    <label class="search">${icon('search', 20)}<input type="search" placeholder="${esc(t.dirSearch)}" aria-label="${esc(t.dirSearch)}"></label>
    <div class="chips-row" role="group">${chips}</div>
    <p class="dir-count" aria-live="polite" data-tpl="${esc(t.dirShowing)}"></p>
  </div>
  <ul class="entries">${dir.items.map((it) => entryCard(it, dir, lang)).join('')}</ul>
  <p class="dir-none" hidden>${esc(t.dirNone)}</p>
  <p class="dir-note">${icon('info', 18)}<span>${esc((dir.note ? dir.note[lang] : t.dirNote).replace('{date}', fmtDate(dir.collected, lang)))} ${esc(t.dirNotEndorsed)}</span></p>
</section>`;
}

function officeCard(office, lang) {
  const t = site[lang];
  return `<section class="office" aria-labelledby="office-h">
  <span class="kicker">${icon('check', 18)}${esc(t.dirOffice)}</span>
  <h2 id="office-h">${esc(office.name[lang])}</h2>
  <div class="office-grid">
    <p class="e-row">${icon('pin', 20)}<span>${esc(office.address)}</span></p>
    <p class="e-row">${icon('clock', 20)}<span>${esc(t.dirHours)}: ${esc(office.hours[lang])}</span></p>
  </div>
  <div class="e-actions"><a class="btn pri sm" href="${mapsUrl(office.name.pl, office.address, office.placeId)}" rel="noopener" target="_blank">${icon('pin', 18)}<span>${esc(t.dirMap)}</span></a><a class="btn soft sm" href="${telHref(office.phone)}">${icon('phone', 18)}<span>${esc(office.phone)}</span></a></div>
</section>`;
}

function hub(tp, lang) {
  const t = site[lang];
  const d = tp[lang];
  const path = `/${tp.slug}/`;
  const trail = [[t.home, url(lang, '/')], [d.name, url(lang, path)]];
  const dir = tp.directory ? directories[tp.directory] : null;
  const parts = [];
  if (tp.office) parts.push(officeCard(dir.office, lang));
  if (tp.slug === 'housing') parts.push(`<a class="plan-cta cm-cta" href="${url(lang, '/rent-prices/')}"><span class="ic ic1">${icon('home', 28)}</span><span><strong>${esc(community[lang].rent.title)}</strong><span>${esc(community[lang].rent.description)}</span></span>${icon('arrow', 22)}</a>`);
  if (tp.slug === 'explore') parts.push(`<a class="plan-cta cm-cta" href="${url(lang, '/events/')}"><span class="ic ic1">${icon('user', 28)}</span><span><strong>${esc(community[lang].event.title)}</strong><span>${esc(community[lang].event.description)}</span></span>${icon('arrow', 22)}</a>`);
  if (tp.slug === 'explore' && HAS_MAP) parts.push(`<a class="plan-cta map-cta" href="${url(lang, '/map/')}"><span class="ic ic0">${icon('map', 28)}</span><span><strong>${esc(t.map.title)}</strong><span>${esc(t.map.cta)}</span></span>${icon('arrow', 22)}</a>`);
  if (d.agency) parts.push(`<section class="note-box"><h2>${esc(d.agencyTitle)}</h2><p>${esc(d.agency)}</p></section>`);
  if (tp.guides.length) parts.push(`<h2>${esc(t.guidesTitle)}</h2><ul class="gcards">${tp.guides.map((s) => guideCard(s, lang)).join('')}</ul>`);
  if (dir) parts.push(directory(dir, lang, { title: d.dirTitle, intro: d.dirIntro }));
  if (tp.checklist)
    parts.push(`<section class="checks"><h2>${esc(d.checkTitle)}</h2><p>${esc(d.checkIntro)}</p>
    <ol class="checklist">${d.checks.map((c) => `<li>${c}</li>`).join('')}</ol>
    <h3 class="flags-h">${icon('alert', 20)}${esc(d.flagsTitle)}</h3>
    <ul class="flags">${d.flags.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></section>`);
  if (tp.freeDays)
    parts.push(`<section class="free"><h2>${esc(d.freeTitle)}</h2><p>${esc(d.freeIntro)}</p>
    <table class="days"><thead><tr><th scope="col">${esc(d.dayCol)}</th><th scope="col">${esc(d.placesCol)}</th></tr></thead><tbody>
    ${dir.freeDays.map((r) => `<tr><th scope="row">${esc(r[lang])}</th><td>${esc(r.places[lang])}</td></tr>`).join('')}</tbody></table>
    <p class="src-line">${t.source}: ${dir.freeSource.map((s) => `<a href="${s.url}" rel="noopener" target="_blank">${esc(s.name)}</a>`).join(', ')}</p></section>`);
  if (tp.gallery)
    parts.push(`<section class="gallery" id="gallery" aria-labelledby="gal-h"><h2 id="gal-h">${esc(t.galleryTitle)}</h2><p>${esc(t.galleryIntro)}</p>
    <ul class="gal-grid">${tp.gallery.map((n) => `<li><a href="/img/${n}-1600.webp" data-cap="${esc(images[n][lang])}">${picture(n, lang, { sizes: '(max-width: 640px) 50vw, 280px' })}</a></li>`).join('')}</ul>
    <dialog class="lightbox" aria-label="${esc(t.galleryTitle)}"><figure><img alt=""><figcaption></figcaption></figure>
      <button class="lb-btn lb-close" type="button" aria-label="${esc(t.galleryClose)}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      <button class="lb-btn lb-prev" type="button" aria-label="${esc(t.galleryPrev)}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
      <button class="lb-btn lb-next" type="button" aria-label="${esc(t.galleryNext)}"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
    </dialog></section>`);
  if (d.tips) parts.push(`<ul class="tips">${d.tips.map((x) => `<li>${icon('check', 20)}<span>${esc(x)}</span></li>`).join('')}</ul>`);
  parts.push(`<h2 class="links-h">${esc(t.officialLinks)}</h2>${officialLinks(d.links)}`);
  const body = `
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<span class="kicker">${icon(tp.icon, 20)}${esc(d.name)}</span><h1>${esc(d.title)}</h1><p class="lead">${esc(d.intro)}</p>${dir ? `<p class="jump"><a class="btn pri" href="#list">${esc(fill(d.tagline, tp))}</a></p>` : ''}</div>
  <div class="head-img">${picture(tp.image, lang, { eager: true })}</div>
</div></section>
<div class="wrap hub-body">
  ${parts.join('\n  ')}
</div>`;
  const jsonld = [crumbsLd(trail)];
  if (dir)
    jsonld.push({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: d.dirTitle || d.title,
      numberOfItems: dir.items.length,
      itemListElement: dir.items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: tr(it.name, lang), url: it.website || it.profile || mapsUrl(tr(it.name, 'en'), it.address, it.placeId) })),
    });
  return layout({ lang, path, title: `${d.seo || d.title} | ${site.name}`, description: fill(d.description, tp), active: tp.slug, body, jsonld, ogImage: tp.image });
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
    ${answersFor(g.slug).length ? `<h2>${esc(answers[lang].name)}</h2><ul class="related">${answersFor(g.slug).map((x) => `<li><a href="${url(lang, `/${answers.slug}/${x.slug}/`)}">${esc(x[lang].q)} ${icon('arrow', 18)}</a></li>`).join('')}</ul>` : ''}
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
  return layout({ lang, path, title: `${d.seo || d.title} | ${site.name}`, description: d.description, active: tp.slug, body, jsonld, ogImage: g.image });
}

function checklistPage(lang) {
  const t = site[lang];
  const d = plan[lang];
  const path = `/${plan.slug}/`;
  const trail = [[t.home, url(lang, '/')], [d.name, url(lang, path)]];
  const total = d.groups.reduce((n, g) => n + g.tasks.length, 0);
  let n = 0;
  const body = `
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<span class="kicker">${icon('check', 20)}${esc(d.name)}</span><h1>${esc(d.title)}</h1><p class="lead">${esc(d.intro)}</p></div>
  <div class="head-img">${picture(plan.image, lang, { eager: true })}</div>
</div></section>
<div class="wrap plan" data-key="wsl-30days" data-progress="${esc(d.progress)}" data-done="${esc(d.allDone)}">
  <div class="plan-bar" hidden><div class="plan-meter"><span></span></div><p class="plan-count" aria-live="polite"></p><button class="btn soft sm plan-reset" type="button">${esc(d.reset)}</button></div>
  ${d.groups.map((g) => `<section class="plan-group"><h2>${esc(g.h)}</h2><ol class="plan-list">${g.tasks.map((x) => { n += 1; return `<li class="plan-item"><label><input type="checkbox" data-id="${x.id}"><span class="plan-num" aria-hidden="true">${n}</span><span class="plan-text"><strong>${esc(x.t)}</strong><span>${esc(x.d)}</span></span></label><a class="plan-link" href="${x.link}">${esc(d.open)} ${icon('arrow', 18)}</a></li>`; }).join('')}</ol></section>`).join('\n  ')}
</div>`;
  const jsonld = [crumbsLd(trail), { '@context': 'https://schema.org', '@type': 'HowTo', name: d.title, description: d.description, totalTime: 'P30D', step: d.groups.flatMap((g) => g.tasks).map((x, i) => ({ '@type': 'HowToStep', position: i + 1, name: x.t, text: x.d, url: abs(x.link) })) }];
  void total;
  return layout({ lang, path, title: `${d.seo} | ${site.name}`, description: d.description, body, jsonld, ogImage: plan.image });
}

function infoPage(pg, lang) {
  const t = site[lang];
  const d = pg[lang];
  const path = `/${pg.slug}/`;
  const trail = [[t.home, url(lang, '/')], [d.name, url(lang, path)]];
  const fillIn = (h) => h.replaceAll('{email}', info.email);
  const body = `
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<h1>${esc(d.title)}</h1><p class="lead">${esc(d.intro)}</p>${pg.slug === 'privacy' ? `<p class="checked">${icon('check', 18)}<span>${esc(t.updated)}: <time datetime="${info.updated}">${fmtDate(info.updated, lang)}</time></span></p>` : ''}</div>
  <div class="head-img">${picture(pg.image, lang, { eager: true })}</div>
</div></section>
<div class="wrap prose">
${d.sections.map((x) => `  <section><h2>${esc(x.h)}</h2>${fillIn(x.body)}</section>`).join('\n')}
</div>`;
  return layout({ lang, path, title: `${d.seo} | ${site.name}`, description: d.description, body, jsonld: [crumbsLd(trail)], ogImage: pg.image });
}

function offlinePage(lang) {
  const t = site[lang];
  const links = [[plan[lang].name, `/${plan.slug}/`], ...Object.values(guides).map((x) => [x[lang].h1, `/guides/${x.slug}/`])];
  const body = `<section class="sec nf"><div class="wrap"><h1>${esc(t.offlineTitle)}</h1><p class="lead">${esc(t.offlineText)}</p><p><a class="btn pri" href="${url(lang, '/')}">${esc(t.offlineRetry)}</a></p>
  <h2>${esc(t.offlineSaved)}</h2><ul class="offline-list">${links.map(([n, p]) => `<li><a href="${url(lang, p)}">${esc(n)}</a></li>`).join('')}</ul></div></section>`;
  return layout({ lang, path: '/offline.html', title: `${t.offlineTitle} | ${site.name}`, description: t.offlineText, body })
    .replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"');
}

function notFound(lang) {
  const t = site[lang];
  const body = `<section class="sec nf"><div class="wrap"><h1>${esc(t.notFoundTitle)}</h1><p class="lead">${esc(t.notFoundText)}</p><p><a class="btn pri" href="${url(lang, '/')}">${esc(t.backHome)}</a></p>
  <ul class="cards small">${topics.map((tp, i) => `<li class="card"><div class="ic ic${i % 2}">${icon(tp.icon, 26)}</div><h3><a href="${url(lang, `/${tp.slug}/`)}">${esc(tp[lang].name)}</a></h3></li>`).join('')}</ul></div></section>`;
  return layout({ lang, path: '/404.html', title: `${t.notFoundTitle} | ${site.name}`, description: t.notFoundText, body })
    .replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"');
}

// ---------- map of every place with an address (needs content/geo.json, made by scripts/geocode.mjs) ----------
const GEO = existsSync(join(ROOT, 'content/geo.json')) ? read('content/geo.json') : {};
// Directory id -> the topic page it belongs to, in the order the filter chips show.
const MAP_GROUPS = [['universities', 'universities'], ['housing', 'housing'], ['trc', 'residence-card'], ['help', 'free-help'], ['places', 'explore']];
function mapPoints(lang) {
  const pts = [];
  for (const [id, slug] of MAP_GROUPS) {
    const dir = directories[id];
    if (!dir) continue;
    for (const it of [...(dir.office ? [dir.office] : []), ...dir.items]) {
      const pos = it.address && GEO[`${id}:${tr(it.name, 'en')}`];
      if (!pos) continue;
      const type = it === dir.office ? site[lang].dirOffice : dir.types[it.type][lang];
      pts.push({ g: id, n: tr(it.name, lang), t: type, a: it.address, p: pos, m: mapsUrl(tr(it.name, it === dir.office ? 'pl' : 'en'), it.address, it.placeId), s: url(lang, `/${slug}/`) + '#list' });
    }
  }
  return pts;
}
const HAS_MAP = mapPoints('en').length > 0;

function mapPage(lang) {
  const t = site[lang];
  const d = t.map;
  const path = '/map/';
  const trail = [[t.home, url(lang, '/')], [d.name, url(lang, path)]];
  const pts = mapPoints(lang);
  const groups = MAP_GROUPS.filter(([id]) => pts.some((p) => p.g === id)).map(([id, slug]) => ({ id, slug, name: topicBySlug[slug][lang].name, n: pts.filter((p) => p.g === id).length }));
  const chips = [`<button type="button" class="chip on" data-group="all" aria-pressed="true">${esc(d.all)} <b>${pts.length}</b></button>`]
    .concat(groups.map((g) => `<button type="button" class="chip" data-group="${g.id}" aria-pressed="false"><i class="mdot m-${g.id}" aria-hidden="true"></i>${esc(g.name)} <b>${g.n}</b></button>`))
    .join('');
  const data = { points: pts, open: d.open, see: d.see, sections: Object.fromEntries(groups.map((g) => [g.id, g.name])) };
  const body = `
<section class="page-head map-head"><div class="wrap">
  ${crumbs(lang, trail)}<span class="kicker">${icon('map', 20)}${esc(d.name)}</span><h1>${esc(d.title)}</h1><p class="lead">${esc(d.intro)}</p>
</div></section>
<div class="wrap map-body">
  <div class="chips-row map-chips" role="group" aria-label="${esc(d.name)}">${chips}</div>
  <div class="map-frame"><div class="map-canvas" role="region" aria-label="${esc(d.title)}" data-hint="${esc(d.hint)}"><p class="map-loading">${esc(d.loading)}</p></div></div>
  <p class="dir-note">${icon('info', 18)}<span>${esc(d.note)}</span></p>
  <details class="map-list"><summary>${esc(d.list.replace('{n}', pts.length))}</summary>
  ${groups.map((g) => `<section><h2><i class="mdot m-${g.id}" aria-hidden="true"></i><a href="${url(lang, `/${g.slug}/`)}">${esc(g.name)}</a></h2><ul>${pts.filter((p) => p.g === g.id).map((p) => `<li><a href="${p.m}" rel="noopener" target="_blank">${esc(p.n)}</a><span>${esc(p.a)}</span></li>`).join('')}</ul></section>`).join('\n  ')}
  </details>
</div>
<script type="application/json" id="map-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
  const jsonld = [crumbsLd(trail), { '@context': 'https://schema.org', '@type': 'Map', name: d.title, description: d.description, url: abs(url(lang, path)), mapType: 'https://schema.org/VenueMap' }];
  return layout({ lang, path, title: `${d.seo} | ${site.name}`, description: d.description, active: 'explore', body, jsonld, ogImage: 'skyline' });
}

// ---------- quick answers: one short, sourced answer per page (content/answers.json) ----------
const answersFor = (slug) => answers.items.filter((x) => x.guide === slug);
const faqLd = (items, lang) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  inLanguage: lang,
  mainEntity: items.map((x) => ({ '@type': 'Question', name: x[lang].q, acceptedAnswer: { '@type': 'Answer', text: `${x[lang].a} ${x[lang].more}`, url: abs(url(lang, `/${answers.slug}/${x.slug}/`)) } })),
});

function answerPage(x, lang) {
  const t = site[lang];
  const A = answers[lang];
  const d = x[lang];
  const g = guides[x.guide];
  const path = `/${answers.slug}/${x.slug}/`;
  const trail = [[t.home, url(lang, '/')], [A.name, url(lang, `/${answers.slug}/`)], [d.seo, url(lang, path)]];
  const others = [...answers.items.filter((y) => y !== x && y.guide === x.guide), ...answers.items.filter((y) => g.related.includes(y.guide))].slice(0, 5);
  const body = `
<article>
<section class="page-head ans-head"><div class="wrap">
  ${crumbs(lang, trail)}<span class="kicker">${icon('info', 20)}${esc(A.name)}</span><h1>${esc(d.q)}</h1>
</div></section>
<div class="wrap ans-grid">
  <div class="ans-main">
    <section class="ans-box" aria-labelledby="ans-h"><h2 id="ans-h">${esc(A.short)}</h2><p>${esc(d.a)}</p></section>
    <h2>${esc(A.details)}</h2><p>${esc(d.more)}</p>
    <p><a class="btn pri" href="${url(lang, `/guides/${g.slug}/`)}">${esc(A.fullGuide)}: ${esc(g[lang].short)} ${icon('arrow', 18)}</a></p>
    <section class="sources" aria-labelledby="src-h"><h2 id="src-h">${esc(t.sourcesTitle)}</h2>
      <ol>${x.src.map((id) => `<li><a href="${g.sources[id].url}" rel="noopener" target="_blank">${esc(g.sources[id].name)}</a> <span>${esc(hostOf(g.sources[id].url))}</span></li>`).join('')}</ol>
      ${checked(lang, g.lastChecked)}
    </section>
  </div>
  <aside class="guide-side">
    <h2>${esc(A.more)}</h2>
    <ul class="related">${others.map((y) => `<li><a href="${url(lang, `/${answers.slug}/${y.slug}/`)}">${esc(y[lang].q)} ${icon('arrow', 18)}</a></li>`).join('')}<li><a href="${url(lang, `/${answers.slug}/`)}">${esc(A.title)} ${icon('arrow', 18)}</a></li></ul>
  </aside>
</div>
</article>`;
  const jsonld = [faqLd([x], lang), crumbsLd(trail)];
  return layout({ lang, path, title: `${d.seo} | ${site.name}`, description: d.a, active: topicBySlug[g.topic].slug, body, jsonld, ogImage: g.image });
}

function answersHub(lang) {
  const t = site[lang];
  const A = answers[lang];
  const path = `/${answers.slug}/`;
  const trail = [[t.home, url(lang, '/')], [A.name, url(lang, path)]];
  const groups = [...new Set(answers.items.map((x) => x.guide))].map((slug) => guides[slug]); // order of content/answers.json
  const body = `
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<span class="kicker">${icon('info', 20)}${esc(A.name)}</span><h1>${esc(A.title)}</h1><p class="lead">${esc(A.intro)}</p></div>
  <div class="head-img">${picture(answers.image, lang, { eager: true })}</div>
</div></section>
<div class="wrap ans-hub">
${groups.map((g) => `  <section><h2><a href="${url(lang, `/guides/${g.slug}/`)}">${esc(g[lang].short)}</a></h2>
  <ul class="ans-list">${answersFor(g.slug).map((x) => `<li><h3><a href="${url(lang, `/${answers.slug}/${x.slug}/`)}">${esc(x[lang].q)}</a></h3><p>${esc(x[lang].a)}</p></li>`).join('')}</ul></section>`).join('\n')}
</div>`;
  const jsonld = [crumbsLd(trail), faqLd(answers.items, lang)];
  return layout({ lang, path, title: `${A.seo} | ${site.name}`, description: A.description, body, jsonld, ogImage: answers.image });
}

// ---------- community: tips wall, events, rent prices (data comes live from the database via /api/community/) ----------
const field = (id, label, input, hint = '') => `<div class="cm-field"><label for="${id}">${label}${hint ? ` <small>${esc(hint)}</small>` : ''}</label>${input}</div>`;
function communityForm(kind, lang) {
  const C = community[lang];
  const k = C[kind];
  const opt = `<small>(${esc(C.optional)})</small>`;
  let fields = '';
  if (kind === 'tip') {
    fields = field('f-text', esc(k.fText), `<textarea id="f-text" name="text" required minlength="20" maxlength="500" rows="4"></textarea>`, k.fTextHint)
      + `<div class="cm-row">${field('f-topic', esc(k.fTopic), `<select id="f-topic" name="topic" required>${TIP_TOPICS.map((x) => `<option value="${x}">${esc(k.topics[x])}</option>`).join('')}</select>`)}`
      + `${field('f-name', `${esc(k.fName)} ${opt}`, `<input id="f-name" name="name" maxlength="30" autocomplete="nickname">`)}</div>`;
  } else if (kind === 'event') {
    fields = field('f-title', esc(k.fTitle), `<input id="f-title" name="title" required minlength="4" maxlength="90">`)
      + `<div class="cm-row">${field('f-date', esc(k.fDate), `<input id="f-date" name="date" type="date" required>`)}${field('f-time', `${esc(k.fTime)} ${opt}`, `<input id="f-time" name="time" type="time">`)}</div>`
      + field('f-place', esc(k.fPlace), `<input id="f-place" name="place" required minlength="3" maxlength="120">`)
      + field('f-text', `${esc(k.fText)} ${opt}`, `<textarea id="f-text" name="text" maxlength="300" rows="3"></textarea>`)
      + field('f-link', `${esc(k.fLink)} ${opt}`, `<input id="f-link" name="link" type="url" pattern="https://.*" maxlength="300" placeholder="https://">`)
      + `<label class="cm-check"><input type="checkbox" name="free"> ${esc(k.fFree)}</label>`;
  } else {
    fields = `<div class="cm-row">${field('f-district', esc(k.fDistrict), `<select id="f-district" name="district" required>${DISTRICTS.map((x) => `<option>${x}</option>`).join('')}</select>`)}`
      + `${field('f-room', esc(k.fRoom), `<select id="f-room" name="room" required>${ROOMS.map((x) => `<option value="${x}">${esc(k.rooms[x])}</option>`).join('')}</select>`)}</div>`
      + `<div class="cm-row">${field('f-price', esc(k.fPrice), `<input id="f-price" name="price" type="number" inputmode="numeric" required min="300" max="12000" step="1">`)}${field('f-month', esc(k.fMonth), `<input id="f-month" name="month" type="month" required min="2024-01">`)}</div>`
      + `<label class="cm-check"><input type="checkbox" name="bills"> ${esc(k.fBills)}</label>`;
  }
  return `<section class="cm-form-box" aria-labelledby="cm-form-h"><h2 id="cm-form-h">${esc(k.formTitle)}</h2><p class="cm-note">${icon('info', 18)}<span>${esc(C.note)}</span></p>
  <form class="cm-form" data-kind="${kind}" novalidate>${fields}<div class="cm-captcha"></div><button class="btn pri" type="submit">${esc(C.send)}</button><p class="cm-status" role="status" aria-live="polite"></p></form></section>`;
}

function communityPage(pg, lang) {
  const t = site[lang];
  const C = community[lang];
  const k = C[pg.kind];
  const path = `/${pg.slug}/`;
  const trail = [[t.home, url(lang, '/')], [C.name, url(lang, `/${community.hub.slug}/`)], [k.name, url(lang, path)]];
  const strings = { loading: C.loading, notReady: C.notReady, error: C.error, empty: k.empty.replace('{min}', 3), send: C.send, sending: C.sending, thanks: C.thanks, thanksLive: C.thanksLive, invalid: C.failInvalid, captcha: C.failCaptcha, limit: C.failLimit, server: C.failServer, ...(pg.kind === 'tip' ? { by: k.by, all: k.all, topics: k.topics } : {}), ...(pg.kind === 'event' ? { free: k.free, more: k.more } : {}), ...(pg.kind === 'rent' ? { shared: k.shared, rooms: k.rooms, cols: [k.cDistrict, k.cRoom, k.cMedian, k.cRange, k.cCount, k.cBills] } : {}) };
  const body = `
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<span class="kicker">${icon('user', 20)}${esc(C.name)}</span><h1>${esc(k.title)}</h1><p class="lead">${esc(k.intro.replace('{min}', 3))}</p></div>
  <div class="head-img">${picture(pg.image, lang, { eager: true })}</div>
</div></section>
<div class="wrap cm" data-kind="${pg.kind}" data-lang="${lang}" data-sitekey="${esc(site.turnstileSiteKey || '')}">
  <section class="cm-list" aria-live="polite"><p class="cm-msg">${esc(C.loading)}</p></section>
  ${pg.kind === 'rent' ? `<p><a class="more" href="${url(lang, '/housing/')}">${esc(k.housing)} ${icon('arrow', 18)}</a></p>` : ''}
  ${communityForm(pg.kind, lang)}
</div>
<script type="application/json" id="cm-strings">${JSON.stringify(strings).replace(/</g, '\\u003c')}</script>`;
  return layout({ lang, path, title: `${k.seo} | ${site.name}`, description: k.description, body, jsonld: [crumbsLd(trail)], ogImage: pg.image });
}

function communityHub(lang) {
  const t = site[lang];
  const C = community[lang];
  const path = `/${community.hub.slug}/`;
  const trail = [[t.home, url(lang, '/')], [C.name, url(lang, path)]];
  const body = `
<section class="page-head"><div class="wrap head-grid">
  <div>${crumbs(lang, trail)}<span class="kicker">${icon('user', 20)}${esc(C.name)}</span><h1>${esc(C.title)}</h1><p class="lead">${esc(C.intro)}</p></div>
  <div class="head-img">${picture(community.hub.image, lang, { eager: true })}</div>
</div></section>
<div class="wrap hub-body"><ul class="gcards">${community.pages.map((pg) => `<li class="gcard"><a href="${url(lang, `/${pg.slug}/`)}"><div class="gimg">${picture(pg.image, lang, { sizes: '(max-width: 640px) 100vw, 380px' })}</div><div class="gbody"><h3>${esc(C[pg.kind].name)}</h3><p>${esc(C[pg.kind].description)}</p><span class="more">${esc(C[pg.kind].formTitle)} ${icon('arrow', 18)}</span></div></a></li>`).join('')}</ul></div>`;
  return layout({ lang, path, title: `${C.seo} | ${site.name}`, description: C.description, body, jsonld: [crumbsLd(trail)], ogImage: community.hub.image });
}

function adminPage() {
  const A = community.en.admin;
  const body = `<section class="sec"><div class="wrap adm" data-strings='${esc(JSON.stringify(A))}'>
  <h1>${esc(A.title)}</h1>
  <form class="adm-login"><label for="adm-token">${esc(A.token)}</label><input id="adm-token" type="password" autocomplete="current-password" required><button class="btn pri" type="submit">${esc(A.login)}</button><p class="adm-msg" role="status"></p></form>
  <div class="adm-main" hidden>
    <div class="chips-row"><button type="button" class="chip on" data-status="pending">${esc(A.pending)}</button><button type="button" class="chip" data-status="approved">${esc(A.approved)}</button><button type="button" class="btn soft sm adm-all">${esc(A.approveAll)}</button></div>
    <ul class="adm-list"></ul>
  </div>
</div></section>`;
  return layout({ lang: 'en', path: '/admin/', title: `${A.title} | ${site.name}`, description: A.title, body })
    .replace('<meta name="description"', '<meta name="robots" content="noindex, nofollow">\n<meta name="description"')
    .replace(' data-pagefind-body', '');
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
  write(lang, `/${plan.slug}/`, checklistPage(lang));
  write(lang, `/${answers.slug}/`, answersHub(lang));
  write(lang, `/${community.hub.slug}/`, communityHub(lang));
  for (const pg of community.pages) write(lang, `/${pg.slug}/`, communityPage(pg, lang));
  for (const x of answers.items) write(lang, `/${answers.slug}/${x.slug}/`, answerPage(x, lang));
  if (HAS_MAP) write(lang, '/map/', mapPage(lang));
  for (const pg of info.pages) write(lang, `/${pg.slug}/`, infoPage(pg, lang));
  write(lang, '/404.html', notFound(lang));
  if (lang === 'en') write(lang, '/admin/', adminPage());
  write(lang, '/offline.html', offlinePage(lang));
}
console.log(`generate: wrote ${written.length} pages to pages/`);
// List of pages for scripts/og-cards.py (title, section name and photo of each page).
const ogList = [];
for (const lang of LANGS) {
  ogList.push({ key: ogKey(lang, '/'), title: site[lang].ogHome, kicker: site.name, image: 'group' });
  for (const tp of topics) ogList.push({ key: ogKey(lang, `/${tp.slug}/`), title: tp[lang].seo || tp[lang].title, kicker: tp[lang].name, image: tp.image });
  for (const g of Object.values(guides)) ogList.push({ key: ogKey(lang, `/guides/${g.slug}/`), title: g[lang].seo || g[lang].h1, kicker: site[lang].guideWord, image: g.image });
  ogList.push({ key: ogKey(lang, `/${plan.slug}/`), title: plan[lang].title, kicker: plan[lang].name, image: plan.image });
  ogList.push({ key: ogKey(lang, `/${community.hub.slug}/`), title: community[lang].title, kicker: community[lang].name, image: community.hub.image });
  for (const pg of community.pages) ogList.push({ key: ogKey(lang, `/${pg.slug}/`), title: community[lang][pg.kind].title, kicker: community[lang].name, image: pg.image });
  ogList.push({ key: ogKey(lang, `/${answers.slug}/`), title: answers[lang].title, kicker: answers[lang].name, image: answers.image });
  for (const x of answers.items) ogList.push({ key: ogKey(lang, `/${answers.slug}/${x.slug}/`), title: x[lang].q, kicker: answers[lang].name, image: guides[x.guide].image });
  if (HAS_MAP) ogList.push({ key: ogKey(lang, '/map/'), title: site[lang].map.title, kicker: site[lang].map.name, image: 'skyline' });
  for (const pg of info.pages) ogList.push({ key: ogKey(lang, `/${pg.slug}/`), title: pg[lang].title, kicker: site.name, image: pg.image });
}
writeFileSync(join(OUT, 'og-list.json'), JSON.stringify(ogList, null, 1));
// Pages the offline helper (scripts/sw.mjs) saves on install, in English; it adds the Polish twins.
writeFileSync(join(OUT, 'sw-pages.json'), JSON.stringify(['/', '/offline', `/${plan.slug}/`, ...Object.keys(guides).map((s) => `/guides/${s}/`)]));

// ---------- AI assistant knowledge base (RAG): every fact on the site, in small chunks ----------
// The Worker searches these chunks for each question and gives the best ones to the AI model.
const strip = (h) => String(h ?? '').replace(/<li>/g, '\n- ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').trim();
const kb = [];
const add = (lang, title, path, text) => kb.push({ lang, title, url: url(lang, path), text: strip(text) });
const dirHub = Object.fromEntries(topics.filter((tp) => tp.directory).map((tp) => [tp.directory, tp]));
for (const lang of LANGS) {
  const t = site[lang];
  add(lang, site.name, '/', `${site.name} is a reference website for international students in Warsaw, in English and Polish. Sections: ${topics.map((tp) => `${tp[lang].name} (${url(lang, `/${tp.slug}/`)})`).join(', ')}. Guides: ${Object.values(guides).map((g) => `${g[lang].short} (${url(lang, `/guides/${g.slug}/`)})`).join(', ')}.`);
  for (const tp of topics) {
    const d = tp[lang];
    const path = `/${tp.slug}/`;
    add(lang, d.name, path, [d.title, d.intro, ...(d.tips || []), ...(d.links || []).map((l) => `Official link: ${l.title} ${l.url}`)].join('\n'));
    if (d.agency) add(lang, d.agencyTitle, path, d.agency);
    if (tp.checklist) add(lang, d.checkTitle, path, [d.checkIntro, ...d.checks.map((c) => `- ${c}`), d.flagsTitle, ...d.flags.map((c) => `- ${c}`)].join('\n'));
    const dir = tp.directory ? directories[tp.directory] : null;
    if (dir && dir.office) add(lang, dir.office.name[lang], path, `${t.dirOffice}: ${dir.office.name[lang]}. Address: ${dir.office.address}. Phone: ${dir.office.phone}. ${t.dirHours}: ${dir.office.hours[lang]}.`);
    if (dir && tp.freeDays) add(lang, d.freeTitle, path, [d.freeIntro, ...dir.freeDays.map((r) => `- ${r[lang]}: ${r.places[lang]}`)].join('\n'));
  }
  for (const [id, dir] of Object.entries(directories)) {
    const tp = dirHub[id];
    if (!tp) continue;
    for (const it of dir.items) {
      const parts = [`${dir.types[it.type][lang]}: ${tr(it.name, lang)}${tr(it.name, 'en') !== tr(it.name, lang) ? ` (${tr(it.name, 'en')})` : ''}.`];
      if (it.address) parts.push(`Address: ${it.address}.`);
      if (it.phone) parts.push(`Phone: ${it.phone}.`);
      if (it.website) parts.push(`Website: ${it.website}`);
      if (it.profile) parts.push(`study.gov.pl profile: ${it.profile}`);
      if (it.hours) parts.push(`Hours: ${it.hours[lang]}.`);
      if (it.langs) parts.push(`Languages: ${it.langs[lang]}.`);
      if (it.focus) parts.push(`Fields: ${it.focus[lang]}.`);
      if (it.who) parts.push(`Who: ${it.who[lang]}.`);
      if (it.why) parts.push(it.why[lang]);
      if (it.note) parts.push(it.note[lang] + '.');
      if (it.time) parts.push(`Time to allow: ${it.time[lang]}.`);
      if (it.university && dir.universities) parts.push(`University: ${dir.universities[it.university][lang]}.`);
      if (it.rating) parts.push(`Google rating ${it.rating} from ${it.reviews} reviews (collected ${dir.collected}).`);
      add(lang, tr(it.name, lang), `/${tp.slug}/`, parts.join(' '));
    }
  }
  add(lang, plan[lang].title, `/${plan.slug}/`, [plan[lang].intro, ...plan[lang].groups.flatMap((g) => [g.h + ':', ...g.tasks.map((x) => `- ${x.t}: ${x.d} (${x.link})`)])].join('\n'));
  for (const x of answers.items) add(lang, x[lang].q, `/${answers.slug}/${x.slug}/`, `${x[lang].a} ${x[lang].more}`);
  for (const pg of info.pages) add(lang, pg[lang].title, `/${pg.slug}/`, [pg[lang].intro, ...pg[lang].sections.map((x) => `${x.h}: ${x.body.replaceAll('{email}', info.email)}`)].join('\n'));
  for (const g of Object.values(guides)) {
    const d = g[lang];
    const path = `/guides/${g.slug}/`;
    const srcs = Object.values(g.sources).map((x) => `${x.name}: ${x.url}`).join('; ');
    add(lang, d.h1, path, [d.summary, d.who, ...d.glance.map(([k, v]) => `- ${k}: ${v}`), `Sources (checked ${g.lastChecked}): ${srcs}`].join('\n'));
    d.steps.forEach((st, i) => add(lang, `${d.short}, step ${i + 1}: ${st.title}`, path, st.body));
    add(lang, `${d.short}: tips`, path, d.tips.join('\n'));
  }
}
const kbJson = JSON.stringify(kb);
let hash = 0;
for (let i = 0; i < kbJson.length; i++) hash = (hash * 31 + kbJson.charCodeAt(i)) | 0;
writeFileSync(join(ROOT, 'src/knowledge.gen.js'), `// Generated by scripts/generate.mjs from content/. Do not edit by hand.\nexport const VERSION = '${(hash >>> 0).toString(36)}';\nexport const CHUNKS = ${kbJson};\n`);
console.log(`generate: knowledge base with ${kb.length} chunks`);
