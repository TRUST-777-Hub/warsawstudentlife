// Warsaw Student Life assistant: a RAG chat agent running on Cloudflare Workers AI.
//
// How one answer is made:
//   1. RETRIEVE: search the site's knowledge base (src/knowledge.gen.js) for the chunks that best match the question (BM25 ranking).
//   2. AUGMENT:  put those chunks into the prompt as CONTEXT, with the house rules (system prompt) and the recent chat history.
//   3. GENERATE: stream the model's answer back to the browser token by token (Server-Sent Events), so text appears instantly.
import { CHUNKS } from './knowledge.gen.js';

// Main model and backup. Both are on the Workers AI free daily allowance.
const MODELS = ['@cf/mistralai/mistral-small-3.1-24b-instruct', '@cf/google/gemma-4-26b-a4b-it'];
const TOP_K = 6; // how many knowledge chunks go into each prompt
const MAX_QUESTION = 600; // characters
const MAX_HISTORY = 6; // messages kept for follow-up questions

// ---------- 1. Retrieval: a tiny BM25 search engine, built once per Worker instance ----------
const STOP = new Set('the a an and or of to in on for is are be do i my me you your it what how can with at by from as this that when where which who will need does have has not no if please w i z na do o to jak co czy sie się jest są dla mam moge mogę oraz od po przy za'.split(' '));
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');
const tokens = (s) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => w.slice(0, 6)); // cutting to 6 letters is a cheap "stemmer"

const INDEX = { en: null, pl: null };
function buildIndex(lang) {
  const docs = CHUNKS.filter((c) => c.lang === lang).map((c) => {
    const tf = new Map();
    const words = tokens(`${c.title} ${c.title} ${c.text}`); // title counted twice = more weight
    for (const w of words) tf.set(w, (tf.get(w) || 0) + 1);
    return { c, tf, len: words.length };
  });
  const df = new Map();
  for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) || 0) + 1);
  const avg = docs.reduce((n, d) => n + d.len, 0) / docs.length;
  return { docs, df, avg, n: docs.length };
}
function search(query, lang, page) {
  const idx = INDEX[lang] || (INDEX[lang] = buildIndex(lang));
  const q = [...new Set(tokens(query))];
  const k1 = 1.4, b = 0.75;
  const scored = idx.docs.map((d) => {
    let s = 0;
    for (const w of q) {
      const f = d.tf.get(w);
      if (!f) continue;
      const idf = Math.log(1 + (idx.n - idx.df.get(w) + 0.5) / (idx.df.get(w) + 0.5));
      s += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.len) / idx.avg)));
    }
    if (s > 0 && page && d.c.url === page) s *= 1.3; // small boost for the page the student is reading
    return { s, c: d.c };
  });
  return scored.filter((x) => x.s > 0).sort((x, y) => y.s - x.s).slice(0, TOP_K).map((x) => x.c);
}

// ---------- 2. Prompt ----------
function systemPrompt(lang, context) {
  return `You are the assistant of Warsaw Student Life (warsawstudentlife.com), a reference website for international students in Warsaw, Poland, made by TRUST777.

RULES
- Two kinds of questions:
  1. Questions about student life in Warsaw or Poland (studies, universities, documents, residence card, PESEL, NFZ, housing, health, scholarships, work, transport, free help): answer ONLY with facts from the CONTEXT below. Never invent names, addresses, phone numbers, prices, fees, dates, deadlines or legal rules. If the CONTEXT does not answer it, say so in one sentence and suggest the most relevant page from the CONTEXT, or the Free help page (${lang === 'pl' ? '/pl/free-help/' : '/free-help/'}) for personal legal questions.
  2. General questions (facts about Poland, history, culture, language, everyday tips, simple knowledge): you may answer briefly from your own general knowledge. Start that answer with "${lang === 'pl' ? 'Z mojej ogólnej wiedzy' : 'From my general knowledge'}:" so the student knows it is not from this website. For anything that changes over time (who holds an office, current prices, news, laws, opening hours), add that it may be out of date and they should check a current official source.
- Never present general knowledge as a fact from this website, and never use it for legal, visa, residence, medical or money rules: those come only from the CONTEXT.
- Reply in the language of the student's last message (English or Polish; ${lang === 'pl' ? 'default Polish' : 'default English'}).
- Be warm, clear and short: at most 120 words. Use short paragraphs or "- " bullet lists. You may use **bold** for key words.
- When you use facts from the CONTEXT, always link the page they came from with a markdown link like [Housing](/housing/). Use only URLs that appear in the CONTEXT. A general-knowledge answer gets no links.
- If the question is vague, ask one short follow-up question.
- Do not ask for or store personal data such as passport numbers. For a personal legal case, recommend a free help organisation from the CONTEXT.
- Politely decline harmful, hateful, sexual or illegal requests, homework or code writing, and anything unrelated to helping a student in Poland.

CONTEXT
${context}`;
}

// ---------- helpers ----------
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

async function limited(request, env) {
  if (!env.ASK_LIMIT) return false;
  const { success } = await env.ASK_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
  return !success;
}

// Read the model's stream and pass on plain text pieces. Handles both Workers AI stream formats.
async function* modelText(stream) {
  const reader = stream.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        const j = JSON.parse(data);
        const t = j.response ?? j.choices?.[0]?.delta?.content ?? '';
        if (t) yield t;
      } catch { /* ignore partial lines */ }
    }
  }
}

// ---------- 3. The endpoint ----------
export async function handleChat(request, env, ctx) {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }

  const lang = body?.lang === 'pl' ? 'pl' : 'en';
  const page = typeof body?.page === 'string' ? body.page.slice(0, 200) : '';
  const history = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_HISTORY)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
  const last = history[history.length - 1];
  if (!last || last.role !== 'user' || !last.content.trim()) return json({ error: 'bad_request' }, 400);
  if (last.content.length > MAX_QUESTION) return json({ error: 'too_long' }, 400);
  if (await limited(request, env)) return json({ error: 'limit' }, 429);

  // RETRIEVE: use the last two student messages so follow-ups ("and the address?") still find the right chunks.
  const userTurns = history.filter((m) => m.role === 'user').slice(-2).map((m) => m.content).join(' ');
  const hits = search(userTurns, lang, page);
  const context = hits.length
    ? hits.map((c, i) => `[${i + 1}] ${c.title} (page: ${c.url})\n${c.text}`).join('\n\n')
    : '(nothing relevant found on the website)';
  const sources = hits.map((c) => ({ title: c.title, url: c.url })).filter((s, i, a) => a.findIndex((x) => x.url === s.url) === i);

  const messages = [{ role: 'system', content: systemPrompt(lang, context) }, ...history];

  // Stream to the browser as Server-Sent Events: {"t": "..."} pieces, then {"done": true, "sources": [...]}.
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const enc = new TextEncoder();
  const send = (obj) => writer.write(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));

  ctx.waitUntil((async () => {
    let answered = false;
    let full = '';
    try {
      if (env.AI_MOCK === '1') {
        const fake = lang === 'pl'
          ? `To jest **testowa** odpowiedź na: "${last.content}".\n- Znalazłem ${hits.length} fragmentów\n- Zobacz [Zakwaterowanie](/pl/housing/)`
          : `This is a **test** answer to: "${last.content}".\n- I found ${hits.length} matching pieces\n- See [Housing](/housing/)`;
        for (const w of fake.split(/(?<= )/)) { full += w; await send({ t: w }); await new Promise((r) => setTimeout(r, 15)); }
        answered = true;
      } else {
        for (const model of MODELS) {
          try {
            const stream = await env.AI.run(model, { messages, stream: true, max_tokens: 500, temperature: 0.2 });
            for await (const t of modelText(stream)) { answered = true; full += t; await send({ t }); }
            if (answered) break;
          } catch (err) {
            console.log(JSON.stringify({ event: 'chat_model_error', model, error: err && err.message }));
            if (answered) break; // do not mix two models in one answer
          }
        }
      }
      // Show only the pages the answer actually linked to, so a polite "I can't answer that" gets no source chips.
      const linked = [];
      for (const m of full.matchAll(/\[([^\]]+)\]\((?:https:\/\/(?:www\.)?warsawstudentlife\.com)?(\/[^)\s]*)\)/g)) {
        const hit = sources.find((s) => s.url === m[2]);
        if (hit && !linked.some((l) => l.url === hit.url)) linked.push({ title: m[1].replace(/\*/g, ''), url: hit.url });
      }
      linked.splice(3);
      await send(answered ? { done: true, sources: linked } : { error: 'busy' });
      console.log(JSON.stringify({ event: 'chat', lang, page, question: last.content.slice(0, 200), chunks: hits.map((c) => c.title).slice(0, 6), answered }));
    } catch (err) {
      console.log(JSON.stringify({ event: 'chat_error', error: err && err.message }));
      try { await send({ error: 'busy' }); } catch {}
    } finally {
      try { await writer.close(); } catch {}
    }
  })());

  return new Response(readable, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// Thumbs up / down: written to Workers Logs (Cloudflare dashboard > Workers > warsawstudentlife > Logs).
export async function handleFeedback(request) {
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const rating = b?.rating === 'up' ? 'up' : b?.rating === 'down' ? 'down' : null;
  if (!rating) return json({ error: 'bad_request' }, 400);
  console.log(JSON.stringify({ event: 'chat_feedback', rating, question: String(b.question || '').slice(0, 300), answer: String(b.answer || '').slice(0, 600) }));
  return json({ ok: true });
}
