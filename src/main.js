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
