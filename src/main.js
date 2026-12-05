// Entry point bundled by Vite on every page.
import '@fontsource-variable/inter';
import './styles/tokens.css';
import './styles/main.css';

// Homepage photo slider: fades every 5 seconds, with dots and a pause button.
// It does not move by itself for people who turned on "reduce motion".
for (const slider of document.querySelectorAll('.slider')) {
  const slides = [...slider.querySelectorAll('.slide')];
  const dots = [...slider.querySelectorAll('.dot')];
  const pause = slider.querySelector('.pause');
  let index = 0;
  let timer = null;

  const show = (n) => {
    slides[index].classList.remove('on');
    dots[index].classList.remove('on');
    index = n;
    slides[index].classList.add('on');
    dots[index].classList.add('on');
  };
  const play = () => {
    timer = setInterval(() => show((index + 1) % slides.length), 5000);
    pause.classList.remove('paused');
    pause.setAttribute('aria-label', pause.dataset.pause);
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    pause.classList.add('paused');
    pause.setAttribute('aria-label', pause.dataset.play);
  };

  dots.forEach((dot, n) => dot.addEventListener('click', () => show(n)));
  pause.addEventListener('click', () => (timer ? stop() : play()));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) stop();
  else play();
}

// Phone menu: close the panel after a tab is tapped (the Menu button itself needs no code).
const menu = document.getElementById('menu');
if (menu && menu.hidePopover) {
  menu.addEventListener('click', (e) => {
    if (e.target.closest('a') && menu.matches(':popover-open')) menu.hidePopover();
  });
}

// Guides: show one step at a time with Back / Next, like pages of a booklet.
// Without JavaScript (and for Google) every step is simply shown in a list.
const steps = document.querySelector('.gsteps');
const nav = document.querySelector('.stepnav');
if (steps && nav) {
  const items = [...steps.children];
  const back = nav.querySelector('.step-back');
  const next = nav.querySelector('.step-next');
  const count = nav.querySelector('.step-count');
  const bar = nav.querySelector('.stepbar span');
  const done = nav.querySelector('.step-done');
  const mode = nav.querySelector('.step-mode');
  const controls = [nav.querySelector('.stepbar'), nav.querySelector('.stepbtns')];
  let current = 0;
  let paged = true;

  const render = (scroll) => {
    items.forEach((li, i) => (li.hidden = paged && i !== current));
    steps.classList.toggle('paged', paged);
    controls.forEach((el) => (el.hidden = !paged));
    count.textContent = nav.dataset.of.replace('{n}', current + 1).replace('{total}', items.length);
    bar.style.width = `${((current + 1) / items.length) * 100}%`;
    back.disabled = current === 0;
    next.disabled = current === items.length - 1;
    done.hidden = !paged || current !== items.length - 1;
    mode.textContent = paged ? nav.dataset.all : nav.dataset.one;
    // Bring the new step's title into view, just under the sticky header.
    if (scroll) window.scrollTo({ top: steps.getBoundingClientRect().top + window.scrollY - 96 });
  };
  back.addEventListener('click', () => { current -= 1; render(true); });
  next.addEventListener('click', () => { current += 1; render(true); });
  mode.addEventListener('click', () => { paged = !paged; render(false); });
  nav.hidden = false;
  render(false);
}

// Directories: live search box and type filters. Without JavaScript the full list still shows.
for (const dir of document.querySelectorAll('.dir')) {
  const tools = dir.querySelector('.dir-tools');
  const input = tools.querySelector('input');
  const chips = [...tools.querySelectorAll('.chip')];
  const count = tools.querySelector('.dir-count');
  const none = dir.querySelector('.dir-none');
  const entries = [...dir.querySelectorAll('.entry')];
  let filter = 'all';

  const apply = () => {
    const words = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const e of entries) {
      const ok = (filter === 'all' || e.dataset.type === filter) && words.every((w) => e.dataset.search.includes(w));
      e.hidden = !ok;
      if (ok) shown += 1;
    }
    count.textContent = count.dataset.tpl.replace('{n}', shown).replace('{total}', entries.length);
    none.hidden = shown > 0;
  };
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      filter = chip.dataset.filter;
      chips.forEach((c) => {
        c.classList.toggle('on', c === chip);
        c.setAttribute('aria-pressed', String(c === chip));
      });
      apply();
    }),
  );
  input.addEventListener('input', apply);
  tools.hidden = false;
  apply();
}

// ---------- AI chat assistant ----------
import './chat-ui.js';

// ---------- Photo gallery on Explore: tap a photo to see it big ----------
// Without JavaScript each photo is a plain link to the large file.
const gallery = document.querySelector('.gallery');
if (gallery) {
  const links = [...gallery.querySelectorAll('.gal-grid a')];
  const box = gallery.querySelector('.lightbox');
  const img = box.querySelector('img');
  const cap = box.querySelector('figcaption');
  let at = 0;
  const show = (n) => {
    at = (n + links.length) % links.length;
    img.src = links[at].getAttribute('href');
    img.alt = links[at].dataset.cap;
    cap.textContent = links[at].dataset.cap;
  };
  links.forEach((a, n) => a.addEventListener('click', (e) => { e.preventDefault(); show(n); box.showModal(); }));
  box.querySelector('.lb-close').addEventListener('click', () => box.close());
  box.querySelector('.lb-prev').addEventListener('click', () => show(at - 1));
  box.querySelector('.lb-next').addEventListener('click', () => show(at + 1));
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(at - 1);
    if (e.key === 'ArrowRight') show(at + 1);
  });
  let x0 = null;
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 50) show(at + (dx < 0 ? 1 : -1));
    x0 = null;
  });
}

// ---------- First 30 days checklist: ticks are saved on this device (localStorage) ----------
const plan = document.querySelector('.plan');
if (plan) {
  const boxes = [...plan.querySelectorAll('input[type="checkbox"]')];
  const bar = plan.querySelector('.plan-bar');
  const meter = plan.querySelector('.plan-meter span');
  const count = plan.querySelector('.plan-count');
  const KEY = plan.dataset.key;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode */ }
  const update = () => {
    const done = boxes.filter((b) => b.checked).length;
    meter.style.width = `${(done / boxes.length) * 100}%`;
    count.textContent = done === boxes.length ? plan.dataset.done : plan.dataset.progress.replace('{done}', done).replace('{total}', boxes.length);
    plan.classList.toggle('complete', done === boxes.length);
    boxes.forEach((b) => b.closest('.plan-item').classList.toggle('done', b.checked));
  };
  boxes.forEach((b) => {
    b.checked = !!saved[b.dataset.id];
    b.addEventListener('change', () => {
      saved[b.dataset.id] = b.checked;
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* ignore */ }
      update();
    });
  });
  plan.querySelector('.plan-reset').addEventListener('click', () => {
    saved = {};
    boxes.forEach((b) => { b.checked = false; });
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    update();
  });
  bar.hidden = false;
  update();
}

// ---------- Site search (Pagefind): the index is built after `vite build` into /pagefind/ ----------
// It loads only when someone opens search, so it costs nothing on normal page views.
const searchBox = document.querySelector('dialog.sitesearch');
const searchBtn = document.querySelector('.search-btn');
if (searchBox && searchBtn) {
  const input = searchBox.querySelector('input');
  const list = searchBox.querySelector('.search-results');
  const status = searchBox.querySelector('.search-status');
  let pagefind = null;
  let timer = null;
  const load = async () => {
    if (!pagefind) {
      pagefind = await import(/* @vite-ignore */ '/pagefind/pagefind.js');
      await pagefind.options({ excerptLength: 22 });
    }
    return pagefind;
  };
  const open = () => {
    searchBox.showModal();
    input.focus();
    load().catch(() => {});
  };
  const run = async () => {
    const q = input.value.trim();
    list.replaceChildren();
    if (q.length < 2) { status.textContent = searchBox.dataset.hint; return; }
    try {
      const pf = await load();
      const res = await pf.debouncedSearch(q, {}, 200);
      if (!res) return; // a newer search replaced this one
      const items = await Promise.all(res.results.slice(0, 8).map((r) => r.data()));
      if (!items.length) { status.textContent = searchBox.dataset.none; return; }
      status.textContent = '';
      for (const it of items) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = it.url;
        const h = document.createElement('strong');
        h.textContent = it.meta.title?.split(' | ')[0] || it.url;
        const p = document.createElement('span');
        p.innerHTML = it.excerpt; // Pagefind escapes page text and only adds <mark> tags
        a.append(h, p);
        li.append(a);
        list.append(li);
      }
    } catch {
      status.textContent = searchBox.dataset.none;
    }
  };
  searchBtn.hidden = false;
  searchBtn.addEventListener('click', open);
  searchBox.querySelector('.search-close').addEventListener('click', () => searchBox.close());
  searchBox.addEventListener('click', (e) => { if (e.target === searchBox) searchBox.close(); });
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 120); });
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if (e.key === '/' && !typing && !searchBox.open) { e.preventDefault(); open(); }
  });
}

// Map page: Leaflet + OpenStreetMap tiles, loaded only on /map/. Pins come from the JSON in #map-data.
const mapEl = document.querySelector('.map-canvas');
if (mapEl) initMap(mapEl);

async function initMap(el) {
  const COLORS = { universities: '#1c8a5f', housing: '#2f6fd6', trc: '#7a4cc2', help: '#0f8b8d', places: '#e07a1f' };
  const [L] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
  const data = JSON.parse(document.getElementById('map-data').textContent);
  el.textContent = '';
  const hover = matchMedia('(hover: hover)').matches;
  const map = L.map(el, { scrollWheelZoom: false, zoomControl: hover }).setView([52.2297, 21.0122], 12);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com" rel="noopener" target="_blank">Leaflet</a>');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" rel="noopener" target="_blank">OpenStreetMap</a>',
  }).addTo(map);
  // Mouse-wheel zoom only after a click, so the page still scrolls past the map.
  map.on('click', () => map.scrollWheelZoom.enable());
  map.on('mouseout', () => map.scrollWheelZoom.disable());

  const link = (href, text, cls, external) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    a.className = cls;
    if (external) Object.assign(a, { rel: 'noopener', target: '_blank' });
    return a;
  };
  const popup = (p) => {
    const box = document.createElement('div');
    box.className = 'pop';
    const tag = document.createElement('span');
    tag.className = `pop-tag m-${p.g}`;
    tag.textContent = p.t;
    const h = document.createElement('strong');
    h.textContent = p.n;
    const addr = document.createElement('span');
    addr.className = 'pop-addr';
    addr.textContent = p.a;
    box.append(tag, h, addr, link(p.m, data.open, 'pop-btn', true), link(p.s, data.see.replace('{section}', data.sections[p.g]), 'pop-more'));
    return box;
  };

  const layers = {};
  const all = [];
  for (const p of data.points) {
    layers[p.g] ||= L.featureGroup().addTo(map);
    const m = L.circleMarker(p.p, { radius: 9, color: '#fff', weight: 2.5, fillColor: COLORS[p.g] || '#1c8a5f', fillOpacity: 1 })
      .bindPopup(() => popup(p), { maxWidth: 280, autoPanPaddingTopLeft: [56, 16], autoPanPadding: [16, 16] });
    // Name on hover for mouse users; hidden while the popup is open so they never overlap.
    if (hover) {
      m.bindTooltip(p.n, { direction: 'top', offset: [0, -8] });
      m.on('popupopen', () => m.closeTooltip());
    }
    layers[p.g].addLayer(m);
    all.push(p.p);
  }
  const fit = (pts) => pts.length && map.fitBounds(pts, { padding: [36, 36], maxZoom: 15 });
  fit(all);

  const chips = [...document.querySelectorAll('.map-chips .chip')];
  chips.forEach((chip) =>
    chip.addEventListener('click', () => {
      const g = chip.dataset.group;
      chips.forEach((c) => {
        c.classList.toggle('on', c === chip);
        c.setAttribute('aria-pressed', String(c === chip));
      });
      map.closePopup();
      for (const [id, layer] of Object.entries(layers)) {
        if (g === 'all' || g === id) layer.addTo(map);
        else layer.remove();
      }
      fit(data.points.filter((p) => g === 'all' || p.g === g).map((p) => p.p));
    }),
  );
}

// Installable app (PWA): register the offline helper and show an "Install the app" button when the browser allows it.
if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
const installBox = document.querySelector('.install');
if (installBox && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone) {
  const btn = installBox.querySelector('.install-btn');
  let deferred = null;
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    installBox.hidden = false;
    btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    installBox.hidden = true;
  });
  addEventListener('appinstalled', () => (installBox.hidden = true));
  // iPhone Safari has no install prompt, so show the two taps instead.
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) {
    installBox.hidden = false;
    installBox.querySelector('.install-ios').hidden = false;
  }
}
import './piano.js';
import './community-ui.js';
