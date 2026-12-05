// Community pages (tips, events, rent prices) and the private /admin/ approval page.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const fmtDate = (iso, lang, opts) => new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', { timeZone: 'UTC', ...opts }).format(new Date(`${iso}T00:00:00Z`));
const pln = (n, lang) => `${new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'en-GB').format(n)} ${lang === 'pl' ? 'zł' : 'PLN'}`;

const root = document.querySelector('.cm');
if (root) initCommunity(root);

async function initCommunity(root) {
  const S = JSON.parse(document.getElementById('cm-strings').textContent);
  const { kind, lang, sitekey } = root.dataset;
  const box = root.querySelector('.cm-list');
  const msg = (text) => { box.replaceChildren(el('p', 'cm-msg', text)); };

  async function load() {
    try {
      const res = await fetch(`/api/community/list?kind=${kind}`, { headers: { Accept: 'application/json' } });
      if (res.status === 503) return msg(S.notReady);
      if (!res.ok) return msg(S.error);
      const data = await res.json();
      if (kind === 'tip') renderTips(data.items);
      else if (kind === 'event') renderEvents(data.items);
      else renderRent(data);
    } catch { msg(S.error); }
  }

  function renderTips(items) {
    if (!items.length) return msg(S.empty);
    const topics = Object.keys(S.topics).filter((k) => items.some((x) => x.topic === k));
    const chips = el('div', 'chips-row');
    const list = el('ul', 'cm-tips');
    const draw = (f) => {
      list.replaceChildren(...items.filter((x) => f === 'all' || x.topic === f).map((x) => {
        const li = el('li', 'cm-tip');
        li.append(el('span', 'badge', S.topics[x.topic]), el('p', '', x.text), el('p', 'cm-meta', `${x.name ? `${S.by} ${x.name} · ` : ''}${fmtDate(x.date, lang, { day: 'numeric', month: 'short', year: 'numeric' })}`));
        return li;
      }));
    };
    for (const k of ['all', ...topics]) {
      const b = el('button', `chip${k === 'all' ? ' on' : ''}`, k === 'all' ? S.all : S.topics[k]);
      b.type = 'button';
      b.addEventListener('click', () => { chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b)); draw(k); });
      chips.append(b);
    }
    draw('all');
    box.replaceChildren(chips, list);
  }

  function renderEvents(items) {
    if (!items.length) return msg(S.empty);
    const list = el('ul', 'cm-events');
    for (const e of items) {
      const li = el('li', 'cm-event');
      const day = el('div', 'cm-day');
      day.append(el('b', '', fmtDate(e.date, lang, { day: 'numeric' })), el('span', '', fmtDate(e.date, lang, { month: 'short' })));
      const body = el('div', 'cm-ebody');
      const h = el('h3', '', e.title);
      const meta = el('p', 'cm-meta', `${fmtDate(e.date, lang, { weekday: 'long' })}${e.time ? `, ${e.time}` : ''} · ${e.place}`);
      body.append(h, meta);
      if (e.text) body.append(el('p', '', e.text));
      const row = el('p', 'cm-erow');
      if (e.free) row.append(el('span', 'badge', S.free));
      if (e.link) { const a = el('a', 'more', S.more); a.href = e.link; a.rel = 'noopener nofollow ugc'; a.target = '_blank'; row.append(a); }
      if (row.childNodes.length) body.append(row);
      li.append(day, body);
      list.append(li);
    }
    box.replaceChildren(list);
  }

  function renderRent(data) {
    const head = el('p', 'cm-count', S.shared.replace('{n}', data.total));
    if (!data.stats.length) return box.replaceChildren(head, el('p', 'cm-msg', S.empty));
    const table = el('table', 'days cm-rent');
    const tr = el('tr');
    S.cols.forEach((c) => { const th = el('th', '', c); th.scope = 'col'; tr.append(th); });
    const thead = el('thead');
    thead.append(tr);
    table.append(thead);
    const tb = el('tbody');
    for (const r of data.stats) {
      const row = el('tr');
      const th = el('th', '', r.district); th.scope = 'row';
      row.append(th, el('td', '', S.rooms[r.room]), el('td', 'cm-n', pln(r.median, lang)), el('td', 'cm-n', `${pln(r.min, lang)} – ${pln(r.max, lang)}`), el('td', 'cm-n', String(r.n)), el('td', 'cm-n', `${r.bills}%`));
      [...row.children].forEach((c, i) => { c.dataset.label = S.cols[i]; }); // labels for the phone card view
      tb.append(row);
    }
    table.append(tb);
    const wrap = el('div', 'cm-table');
    wrap.append(table);
    box.replaceChildren(head, wrap);
  }

  // ---------- form ----------
  const form = root.querySelector('.cm-form');
  const status = form.querySelector('.cm-status');
  const btn = form.querySelector('button[type="submit"]');
  let widget = null;
  const month = form.querySelector('input[type="month"]');
  if (month) { const now = new Date().toISOString().slice(0, 7); month.max = now; month.value = now; }
  const date = form.querySelector('input[type="date"]');
  if (date) date.min = new Date().toISOString().slice(0, 10);

  if (sitekey) {
    const holder = form.querySelector('.cm-captcha');
    const render = () => { widget = window.turnstile.render(holder, { sitekey, language: lang, theme: 'light', size: 'flexible' }); };
    form.addEventListener('focusin', () => {
      if (widget !== null || document.getElementById('cf-turnstile-js')) return;
      const s = document.createElement('script');
      s.id = 'cf-turnstile-js';
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = render;
      document.head.append(s);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); status.textContent = S.invalid; return; }
    const body = { kind, lang };
    for (const f of form.elements) {
      if (!f.name || f.name === 'cf-turnstile-response') continue;
      body[f.name] = f.type === 'checkbox' ? f.checked : f.value.trim();
    }
    if (sitekey) body.token = widget !== null ? window.turnstile.getResponse(widget) : '';
    btn.disabled = true;
    status.textContent = S.sending;
    try {
      const res = await fetch('/api/community/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        status.textContent = j.status === 'approved' ? S.thanksLive : S.thanks;
        status.className = 'cm-status ok';
        form.reset();
        if (month) month.value = new Date().toISOString().slice(0, 7);
        if (j.status === 'approved') load();
      } else {
        status.textContent = { invalid: S.invalid, captcha: S.captcha, limit: S.limit, not_ready: S.notReady }[j.error] || S.server;
        status.className = 'cm-status bad';
      }
    } catch { status.textContent = S.server; status.className = 'cm-status bad'; }
    if (widget !== null) window.turnstile.reset(widget);
    btn.disabled = false;
  });

  load();
}

// ---------- /admin/ ----------
const adm = document.querySelector('.adm');
if (adm) initAdmin(adm);

function initAdmin(adm) {
  const A = JSON.parse(adm.dataset.strings);
  const login = adm.querySelector('.adm-login');
  const main = adm.querySelector('.adm-main');
  const list = adm.querySelector('.adm-list');
  let token = '';
  try { token = sessionStorage.getItem('wsl-admin') || ''; } catch {}
  let view = 'pending';
  let items = [];
  const api = (opts = {}) => fetch(`/api/community/admin${opts.query || ''}`, { method: opts.method || 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });

  async function load() {
    const res = await api({ query: `?status=${view}` });
    if (res.status === 401) { main.hidden = true; login.hidden = false; login.querySelector('.adm-msg').textContent = token ? A.wrong : ''; return; }
    items = (await res.json()).items || [];
    login.hidden = true;
    main.hidden = false;
    adm.querySelector('.adm-all').hidden = view !== 'pending';
    if (!items.length) return list.replaceChildren(el('li', 'cm-msg', A.empty));
    list.replaceChildren(...items.map((it) => {
      const li = el('li', `adm-item${it.ai.ok ? '' : ' flag'}`);
      li.append(el('p', 'cm-meta', `#${it.id} · ${it.kind} · ${it.lang.toUpperCase()} · ${it.created_at.slice(0, 16).replace('T', ' ')} UTC`));
      li.append(el('p', `adm-ai ${it.ai.ok ? 'ok' : 'bad'}`, `${it.ai.ok ? A.aiOk : A.aiBad}${it.ai.reason ? `: ${it.ai.reason}` : ''}`));
      const dl = el('dl', 'adm-data');
      for (const [k, v] of Object.entries(it.data)) { dl.append(el('dt', '', k), el('dd', '', String(v))); }
      li.append(dl);
      const row = el('div', 'e-actions');
      for (const act of view === 'pending' ? ['approve', 'reject', 'delete'] : ['delete']) {
        const b = el('button', `btn sm ${act === 'approve' ? 'pri' : 'soft'}`, A[act]);
        b.type = 'button';
        b.addEventListener('click', async () => { b.disabled = true; await api({ method: 'POST', body: { id: it.id, action: act } }); load(); });
        row.append(b);
      }
      li.append(row);
      return li;
    }));
  }

  login.addEventListener('submit', (e) => {
    e.preventDefault();
    token = login.querySelector('input').value.trim();
    try { sessionStorage.setItem('wsl-admin', token); } catch {}
    load();
  });
  adm.querySelectorAll('[data-status]').forEach((c) => c.addEventListener('click', () => {
    view = c.dataset.status;
    adm.querySelectorAll('[data-status]').forEach((x) => x.classList.toggle('on', x === c));
    load();
  }));
  adm.querySelector('.adm-all').addEventListener('click', async () => {
    const ids = items.filter((x) => x.ai.ok).map((x) => x.id);
    if (ids.length) await api({ method: 'POST', body: { ids, action: 'approve' } });
    load();
  });
  if (token) load();
}
