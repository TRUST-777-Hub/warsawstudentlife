// Community features: student tips, events and room prices, stored in Cloudflare D1 (a free SQLite database).
//
// Flow of one post:  form -> POST /api/community/submit -> checks (fields, Turnstile spam shield, rate limit)
//   -> AI screening (spam, abuse, personal data) -> saved as "pending" -> you approve it on /admin/ -> it appears on the site.
// The table is created automatically on first use, so there are no database commands to run.

const KINDS = ['tip', 'event', 'rent'];
export const TIP_TOPICS = ['housing', 'documents', 'health', 'money', 'transport', 'food', 'study', 'city'];
export const DISTRICTS = ['Bemowo', 'Białołęka', 'Bielany', 'Mokotów', 'Ochota', 'Praga-Południe', 'Praga-Północ', 'Rembertów', 'Śródmieście', 'Targówek', 'Ursus', 'Ursynów', 'Wawer', 'Wesoła', 'Wilanów', 'Włochy', 'Wola', 'Żoliborz'];
export const ROOMS = ['shared', 'studio', 'flat1', 'dorm'];
const MIN_FOR_STATS = 3; // a district shows prices only with 3+ entries (privacy and fairness)
const SCREEN_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra } });

let ready = false;
async function db(env) {
  if (!env.DB) throw new Error('no_db');
  if (!ready) {
    await env.DB.batch([
      env.DB.prepare("CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, lang TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL, ip_hash TEXT, ai TEXT, data TEXT NOT NULL)"),
      env.DB.prepare('CREATE INDEX IF NOT EXISTS posts_kind_status ON posts (kind, status, created_at)'),
    ]);
    ready = true;
  }
  return env.DB;
}

// ---------- validation: every field is checked on the server, whatever the form sent ----------
const str = (v, min, max) => (typeof v === 'string' && v.trim().length >= min && v.trim().length <= max ? v.trim().replace(/\s+/g, ' ') : null);
function clean(kind, b) {
  if (kind === 'tip') {
    const text = str(b.text, 20, 500);
    const topic = TIP_TOPICS.includes(b.topic) ? b.topic : null;
    const name = b.name ? str(b.name, 1, 30) : '';
    return text && topic && name !== null ? { text, topic, name } : null;
  }
  if (kind === 'event') {
    const title = str(b.title, 4, 90);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : null;
    const time = b.time ? (/^\d{2}:\d{2}$/.test(b.time) ? b.time : null) : '';
    const place = str(b.place, 3, 120);
    const text = b.text ? str(b.text, 10, 300) : '';
    const link = b.link ? (/^https:\/\/[^\s<>"]{4,300}$/.test(b.link) ? b.link : null) : '';
    const free = b.free === true || b.free === 'yes';
    const today = new Date().toISOString().slice(0, 10);
    const max = new Date(Date.now() + 366 * 864e5).toISOString().slice(0, 10);
    if (!(title && date && date >= today && date <= max && time !== null && place && text !== null && link !== null)) return null;
    return { title, date, time, place, text, link, free };
  }
  if (kind === 'rent') {
    const district = DISTRICTS.includes(b.district) ? b.district : null;
    const room = ROOMS.includes(b.room) ? b.room : null;
    const price = Number.isInteger(Number(b.price)) ? Number(b.price) : NaN;
    const month = /^\d{4}-\d{2}$/.test(b.month || '') ? b.month : null;
    const bills = b.bills === true || b.bills === 'yes';
    const now = new Date().toISOString().slice(0, 7);
    if (!(district && room && price >= 300 && price <= 12000 && month && month <= now && month >= '2024-01')) return null;
    return { district, room, price, month, bills };
  }
  return null;
}

async function turnstileOk(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true; // not set up yet (local testing)
  if (typeof token !== 'string' || !token) return false;
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    return (await r.json()).success === true;
  } catch {
    return false;
  }
}

async function hashIp(ip) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`wsl:${ip}:${new Date().toISOString().slice(0, 7)}`));
  return [...new Uint8Array(d)].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join('');
}

// AI screening: a quick second opinion for you on the admin page. It never publishes anything by itself.
async function screen(env, kind, data) {
  if (!env.AI || env.AI_MOCK === '1' || kind === 'rent') return { ok: true, reason: kind === 'rent' ? 'numbers only' : 'not checked' };
  const text = kind === 'tip' ? data.text : `${data.title}. ${data.place}. ${data.text} ${data.link}`;
  try {
    const out = await env.AI.run(
      SCREEN_MODEL,
      {
        messages: [
          { role: 'system', content: 'You moderate posts for a website for international students in Warsaw. Reply with JSON only: {"ok": true|false, "reason": "<max 12 words>"}. ok=false if the post is spam, advertising for a paid service, abusive, hateful, sexual, illegal, unrelated to student life, or contains personal data of a private person (phone number, email, home address, full name of someone other than a public organisation).' },
          { role: 'user', content: text.slice(0, 700) },
        ],
        max_tokens: 60,
        temperature: 0,
      },
      env.AI_GATEWAY ? { gateway: { id: env.AI_GATEWAY } } : undefined,
    );
    const m = String(out?.response ?? out?.choices?.[0]?.message?.content ?? '').match(/\{[\s\S]*\}/);
    const j = m ? JSON.parse(m[0]) : null;
    return j && typeof j.ok === 'boolean' ? { ok: j.ok, reason: String(j.reason || '').slice(0, 120) } : { ok: true, reason: 'unclear AI reply' };
  } catch {
    return { ok: true, reason: 'AI check failed' };
  }
}

// ---------- public API ----------
async function submit(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const kind = KINDS.includes(b?.kind) ? b.kind : null;
  const data = kind && clean(kind, b);
  if (!data) return json({ error: 'invalid' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (env.POST_LIMIT) {
    const { success } = await env.POST_LIMIT.limit({ key: ip });
    if (!success) return json({ error: 'limit' }, 429);
  }
  if (!(await turnstileOk(env, b.token, ip))) return json({ error: 'captcha' }, 403);
  const ai = await screen(env, kind, data);
  const auto = env.MODERATION === 'auto' && ai.ok;
  const DB = await db(env);
  await DB.prepare('INSERT INTO posts (kind, lang, status, created_at, ip_hash, ai, data) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(kind, b.lang === 'pl' ? 'pl' : 'en', auto ? 'approved' : 'pending', new Date().toISOString(), await hashIp(ip), JSON.stringify(ai), JSON.stringify(data))
    .run();
  console.log(JSON.stringify({ event: 'community_submit', kind, ai_ok: ai.ok, status: auto ? 'approved' : 'pending' }));
  return json({ ok: true, status: auto ? 'approved' : 'pending' });
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n % 2 ? s[(n - 1) / 2] : Math.round((s[n / 2 - 1] + s[n / 2]) / 2); };

async function list(url, env) {
  const kind = url.searchParams.get('kind');
  const DB = await db(env);
  const cache = { 'Cache-Control': 'public, max-age=60' };
  if (kind === 'tip') {
    const { results } = await DB.prepare("SELECT id, created_at, data FROM posts WHERE kind = 'tip' AND status = 'approved' ORDER BY created_at DESC LIMIT 150").all();
    return json({ items: results.map((r) => ({ id: r.id, date: r.created_at.slice(0, 10), ...JSON.parse(r.data) })) }, 200, cache);
  }
  if (kind === 'event') {
    const { results } = await DB.prepare("SELECT id, data FROM posts WHERE kind = 'event' AND status = 'approved' ORDER BY created_at DESC LIMIT 300").all();
    const today = new Date().toISOString().slice(0, 10);
    const items = results.map((r) => ({ id: r.id, ...JSON.parse(r.data) })).filter((e) => e.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return json({ items }, 200, cache);
  }
  if (kind === 'rent') {
    const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 7);
    const { results } = await DB.prepare("SELECT data FROM posts WHERE kind = 'rent' AND status = 'approved'").all();
    const rows = results.map((r) => JSON.parse(r.data)).filter((r) => r.month >= since);
    const groups = new Map();
    for (const r of rows) {
      const k = `${r.district}|${r.room}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(r);
    }
    const stats = [...groups.entries()]
      .filter(([, g]) => g.length >= MIN_FOR_STATS)
      .map(([k, g]) => { const [district, room] = k.split('|'); const p = g.map((x) => x.price); return { district, room, n: g.length, median: median(p), min: Math.min(...p), max: Math.max(...p), bills: Math.round((100 * g.filter((x) => x.bills).length) / g.length) }; })
      .sort((a, b) => a.district.localeCompare(b.district, 'pl') || a.room.localeCompare(b.room));
    return json({ total: rows.length, stats, min: MIN_FOR_STATS }, 200, cache);
  }
  return json({ error: 'bad_request' }, 400);
}

// ---------- admin API (needs the ADMIN_TOKEN secret) ----------
function isAdmin(request, env) {
  const got = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const want = env.ADMIN_TOKEN || '';
  if (want.length < 12 || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i); // same time for every guess
  return diff === 0;
}

async function admin(request, url, env) {
  if (!isAdmin(request, env)) return json({ error: 'unauthorized' }, 401);
  const DB = await db(env);
  if (request.method === 'GET') {
    const status = ['pending', 'approved'].includes(url.searchParams.get('status')) ? url.searchParams.get('status') : 'pending';
    const { results } = await DB.prepare('SELECT id, kind, lang, status, created_at, ai, data FROM posts WHERE status = ? ORDER BY created_at DESC LIMIT 200').bind(status).all();
    return json({ items: results.map((r) => ({ ...r, ai: JSON.parse(r.ai || '{}'), data: JSON.parse(r.data) })) });
  }
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const ids = (Array.isArray(b?.ids) ? b.ids : [b?.id]).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 100);
  if (!ids.length || !['approve', 'reject', 'delete'].includes(b.action)) return json({ error: 'bad_request' }, 400);
  const q = ids.map(() => '?').join(',');
  const stmt = b.action === 'delete'
    ? DB.prepare(`DELETE FROM posts WHERE id IN (${q})`).bind(...ids)
    : DB.prepare(`UPDATE posts SET status = ? WHERE id IN (${q})`).bind(b.action === 'approve' ? 'approved' : 'rejected', ...ids);
  await stmt.run();
  return json({ ok: true, count: ids.length });
}

export async function handleCommunity(request, env) {
  const url = new URL(request.url);
  try {
    if (url.pathname === '/api/community/submit' && request.method === 'POST') return await submit(request, env);
    if (url.pathname === '/api/community/list' && request.method === 'GET') return await list(url, env);
    if (url.pathname === '/api/community/admin') return await admin(request, url, env);
    return json({ error: 'not_found' }, 404);
  } catch (err) {
    if (err && err.message === 'no_db') return json({ error: 'not_ready' }, 503);
    console.log(JSON.stringify({ event: 'community_error', error: err && err.message }));
    return json({ error: 'server' }, 500);
  }
}
