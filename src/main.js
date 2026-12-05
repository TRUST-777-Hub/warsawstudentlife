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

// ---------- AI helper on guide pages ----------
const ask = document.querySelector('.ask');
if (ask) {
  ask.hidden = false;
  const out = ask.querySelector('.ask-out');
  const note = ask.querySelector('.ask-note');
  const buttons = [...ask.querySelectorAll('button[data-action]')];
  const render = (text) => {
    out.replaceChildren();
    let list = null;
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line) { list = null; continue; }
      if (line.startsWith('- ')) {
        if (!list) { list = document.createElement('ul'); out.append(list); }
        const li = document.createElement('li');
        li.textContent = line.slice(2);
        list.append(li);
      } else {
        list = null;
        const p = document.createElement('p');
        p.textContent = line;
        out.append(p);
      }
    }
  };
  const message = (text) => { out.replaceChildren(); const p = document.createElement('p'); p.className = 'ask-msg'; p.textContent = text; out.append(p); };
  for (const btn of buttons) {
    btn.addEventListener('click', async () => {
      buttons.forEach((b) => { b.disabled = true; b.classList.toggle('on', b === btn); });
      out.hidden = false;
      note.hidden = true;
      message(ask.dataset.loading);
      try {
        const res = await fetch('/api/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guide: ask.dataset.guide, lang: ask.dataset.lang, action: btn.dataset.action }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.answer) { render(data.answer); note.hidden = false; }
        else message(res.status === 429 ? ask.dataset.limit : ask.dataset.error);
      } catch {
        message(ask.dataset.error);
      }
      buttons.forEach((b) => { b.disabled = false; });
    });
  }
}
