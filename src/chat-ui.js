// The chat assistant you see on every page (bottom right).
// It talks to /api/chat in src/chat.js, which streams the answer word by word.
// History lives in sessionStorage so the conversation follows you across pages
// until the tab is closed. Nothing is sent anywhere except the questions you type.

const root = document.getElementById('chat');
const fab = document.querySelector('.chat-fab');

if (root && fab) {
  const T = JSON.parse(root.querySelector('.chat-i18n').textContent);
  const lang = root.dataset.lang;
  const log = root.querySelector('.chat-log');
  const hello = root.querySelector('.chat-hello');
  const form = root.querySelector('.chat-form');
  const input = root.querySelector('#chat-q');
  const sendBtn = root.querySelector('.chat-send');
  const KEY = 'wsl-chat-' + lang;
  const MAX = 600;
  let busy = false;

  // Greeting that changes with the time of day, like a real receptionist.
  const h = new Date().getHours();
  root.querySelector('.chat-greet').textContent = h < 12 ? T.morning : h < 18 ? T.afternoon : T.evening;

  // ----- saved conversation -----
  const load = () => {
    try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch { return []; }
  };
  const save = (msgs) => {
    try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-20))); } catch { /* private mode */ }
  };
  let history = load();

  // ----- safe little markdown: paragraphs, "- " bullets, **bold**, [links](url) -----
  // Built with DOM nodes and textContent only, so the model can never inject HTML.
  const inline = (parent, text) => {
    const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.append(text.slice(last, m.index));
      if (m[1]) {
        const b = document.createElement('strong');
        b.textContent = m[1];
        parent.append(b);
      } else {
        const href = m[3];
        if (href.startsWith('/') || href.startsWith('https://')) {
          const a = document.createElement('a');
          a.href = href;
          a.textContent = m[2];
          if (href.startsWith('https://')) { a.target = '_blank'; a.rel = 'noopener'; }
          parent.append(a);
        } else parent.append(m[2]);
      }
      last = re.lastIndex;
    }
    if (last < text.length) parent.append(text.slice(last));
  };
  const renderMd = (el, text) => {
    el.replaceChildren();
    let list = null;
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line) { list = null; continue; }
      const bullet = /^([-*•]|\d+[.)])\s+/.exec(line);
      if (bullet) {
        if (!list) { list = document.createElement('ul'); el.append(list); }
        const li = document.createElement('li');
        inline(li, line.slice(bullet[0].length));
        list.append(li);
      } else {
        list = null;
        const p = document.createElement('p');
        inline(p, line.replace(/^#+\s*/, ''));
        el.append(p);
      }
    }
  };

  // ----- message bubbles -----
  const scroll = () => { log.scrollTop = log.scrollHeight; };
  const bubble = (role) => {
    const row = document.createElement('div');
    row.className = 'msg ' + (role === 'user' ? 'me' : 'bot');
    const b = document.createElement('div');
    b.className = 'bubble';
    row.append(b);
    log.append(row);
    return { row, b };
  };
  const addUser = (text) => { bubble('user').b.textContent = text; };
  const extras = (row, sources, question, answer) => {
    if (sources && sources.length) {
      const box = document.createElement('div');
      box.className = 'msg-src';
      const lab = document.createElement('span');
      lab.textContent = T.sources;
      box.append(lab);
      for (const s of sources) {
        const a = document.createElement('a');
        a.href = s.url;
        a.textContent = s.title;
        box.append(a);
      }
      row.append(box);
    }
    if (question) {
      const fb = document.createElement('div');
      fb.className = 'msg-fb';
      for (const [rating, label, path] of [
        ['up', T.good, 'M7 10v10H4V10zM7 10l4-7c1.5 0 2.5 1 2.2 2.6L12.6 9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7'],
        ['down', T.bad, 'M17 14V4h3v10zM17 14l-4 7c-1.5 0-2.5-1-2.2-2.6l.6-3.4H5a2 2 0 0 1-2-2.3l1.2-7A2 2 0 0 1 6.2 4H17'],
      ]) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', label);
        btn.title = label;
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
        btn.addEventListener('click', () => {
          fb.querySelectorAll('button').forEach((x) => { x.disabled = true; x.classList.toggle('on', x === btn); });
          const ok = document.createElement('span');
          ok.textContent = T.thanks;
          fb.append(ok);
          fetch('/api/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rating, question, answer }),
          }).catch(() => {});
        });
        fb.append(btn);
      }
      row.append(fb);
    }
  };
  const addBot = (text, sources, question) => {
    const { row, b } = bubble('bot');
    renderMd(b, text);
    extras(row, sources, question, text);
  };
  const replay = () => {
    log.querySelectorAll('.msg').forEach((n) => n.remove());
    hello.hidden = false;
    for (const [i, m] of history.entries()) {
      if (m.role === 'user') addUser(m.content);
      else addBot(m.content, m.sources, history[i - 1]?.content);
    }
    scroll();
  };

  // ----- open / close -----
  const open = () => {
    root.hidden = false;
    fab.hidden = true;
    fab.setAttribute('aria-expanded', 'true');
    document.documentElement.classList.add('chat-open');
    if (!log.querySelector('.msg')) replay();
    scroll();
    if (matchMedia('(min-width: 641px)').matches) input.focus();
  };
  const close = () => {
    root.hidden = true;
    fab.hidden = false;
    fab.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('chat-open');
    fab.focus();
  };
  fab.addEventListener('click', open);
  root.querySelector('.chat-close').addEventListener('click', close);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  root.querySelector('.chat-new').addEventListener('click', () => {
    if (busy) return;
    history = [];
    save(history);
    replay();
    input.focus();
  });
  try { if (sessionStorage.getItem(KEY + '-open') === '1') open(); } catch { /* ignore */ }
  const remember = () => { try { sessionStorage.setItem(KEY + '-open', root.hidden ? '0' : '1'); } catch { /* ignore */ } };
  fab.addEventListener('click', remember);
  root.querySelector('.chat-close').addEventListener('click', remember);

  // ----- asking -----
  const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 140) + 'px'; };
  input.addEventListener('input', grow);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  root.querySelectorAll('.chat-ideas button').forEach((b) =>
    b.addEventListener('click', () => { input.value = b.textContent; form.requestSubmit(); }),
  );

  const ask = async (question) => {
    busy = true;
    sendBtn.disabled = true;
    hello.hidden = true;
    addUser(question);
    history.push({ role: 'user', content: question });
    save(history);

    const { row, b } = bubble('bot');
    b.classList.add('thinking');
    b.innerHTML = '<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>';
    const label = document.createElement('span');
    label.textContent = T.thinking + '...';
    b.append(label);
    scroll();

    let text = '';
    let sources = [];
    let failed = '';
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          page: location.pathname,
          messages: history.slice(-7).map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!res.ok || !res.body) {
        failed = res.status === 429 ? T.limit : T.error;
      } else {
        // Read the Server-Sent Events stream: lines like  data: {"t":"Hello"}
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        let started = false;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop();
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            let msg;
            try { msg = JSON.parse(line.slice(5)); } catch { continue; }
            if (typeof msg.t === 'string' && msg.t !== '') {
              if (!started) { started = true; b.classList.remove('thinking'); b.classList.add('typing'); }
              text += msg.t;
              renderMd(b, text);
              scroll();
            } else if (msg.done) sources = msg.sources || [];
            else if (msg.error) failed = T.error;
          }
        }
      }
    } catch {
      failed = T.error;
    }

    b.classList.remove('thinking', 'typing');
    if (!text) {
      b.classList.add('err');
      b.textContent = failed || T.error;
      history.pop();
      save(history);
    } else {
      renderMd(b, text);
      extras(row, sources, question, text);
      history.push({ role: 'assistant', content: text, sources });
      save(history);
    }
    scroll();
    busy = false;
    sendBtn.disabled = false;
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || busy) return;
    if (q.length > MAX) { addBot(T.tooLong); scroll(); return; }
    input.value = '';
    grow();
    ask(q);
  });
}
