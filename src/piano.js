// Soft piano notes when buttons are clicked. No audio files: each note is built in the browser with the Web Audio API.
// A piano string = a main tone plus quieter overtones that fade out quickly. Visitors can turn it off in the footer.
const KEY = 'wsl-sound';
const read = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
let on = read();
let ctx = null;

// C major pentatonic: any order of these notes sounds pleasant, so a series of clicks plays a little tune.
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
// Each click plays the next note of this short tune, then it starts again.
const TUNE = [0, 2, 4, 2, 5, 4, 3, 1, 0, 4, 5, 7, 6, 4, 2, 0];
let step = 0;

function note(freq, when = 0, gain = 0.16) {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  const t = ctx.currentTime + when;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(gain, t + 0.008); // hammer hits the string
  out.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.25);
  out.gain.exponentialRampToValueAtTime(0.0001, t + 1.4); // string rings out
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.setValueAtTime(freq * 6, t);
  tone.frequency.exponentialRampToValueAtTime(freq * 2, t + 0.6); // bright at first, then mellow
  tone.connect(out).connect(ctx.destination);
  [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3, 0.12, 'sine'], [1.003, 0.4, 'sine']].forEach(([mul, vol, type]) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq * mul;
    g.gain.value = vol;
    o.connect(g).connect(tone);
    o.start(t);
    o.stop(t + 1.5);
  });
}

function play(el) {
  if (!on) return;
  try {
    if (el.matches('.step-next')) { note(SCALE[4]); note(SCALE[6], 0.09); return; } // up
    if (el.matches('.step-back')) { note(SCALE[6]); note(SCALE[4], 0.09); return; } // down
    if (el.matches('input[type="checkbox"]')) {
      if (el.checked) [0, 2, 4].forEach((i, n) => note(SCALE[i + 3] || SCALE[7], n * 0.06, 0.12)); // ticked: a happy chord
      else note(SCALE[1], 0, 0.1);
      return;
    }
    note(SCALE[TUNE[step % TUNE.length]]);
    step += 1;
  } catch { /* no audio on this device: stay silent */ }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('button, .btn, .chip, .tile, input[type="checkbox"]');
  if (el && !el.matches('.sound-toggle')) play(el);
}, true);

// Footer switch: Sound on / Sound off.
for (const btn of document.querySelectorAll('.sound-toggle')) {
  const paint = () => {
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('span').textContent = on ? btn.dataset.on : btn.dataset.off;
    btn.classList.toggle('muted', !on);
  };
  paint();
  btn.hidden = false;
  btn.addEventListener('click', () => {
    on = !on;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* private mode */ }
    paint();
    if (on) { note(SCALE[2]); note(SCALE[4], 0.08); note(SCALE[7], 0.16); }
  });
}
