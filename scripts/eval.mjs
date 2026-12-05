// Tests for the AI assistant. Two levels:
//
//   node scripts/eval.mjs
//     RETRIEVAL test (offline, free, takes 1 second): for every question in evals/cases.json, checks that the
//     search finds the page that holds the answer in its top 6 results. If this fails, the AI cannot answer well.
//
//   node scripts/eval.mjs --live https://warsawstudentlife.com
//     ANSWER test: asks the real assistant every question and checks the answer contains the right facts
//     (e.g. "55.80"), links the right page, starts general answers with "From my general knowledge",
//     and politely declines off-topic requests. Uses about 21 chat requests (paced to stay under the rate limit).
//
// Add a case whenever a student gets a wrong answer, so it never comes back. That is how AI teams work.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { search } from '../src/chat.js';

const ROOT = join(import.meta.dirname, '..');
const cases = JSON.parse(readFileSync(join(ROOT, 'evals/cases.json'), 'utf8'));
const liveAt = process.argv.indexOf('--live');
const base = liveAt > 0 ? (process.argv[liveAt + 1] || 'https://warsawstudentlife.com').replace(/\/$/, '') : null;
const pad = (s, n) => String(s).padEnd(n).slice(0, n);
const has = (text, any) => any.some((w) => text.toLowerCase().includes(w.toLowerCase()));

// ---------- 1. Retrieval ----------
let ok = 0;
let total = 0;
console.log('\nRETRIEVAL (is the right page in the top 6 search results?)\n');
for (const c of cases.filter((x) => x.page)) {
  total += 1;
  const hits = search(c.q, c.lang);
  const rank = hits.findIndex((h) => h.url === c.page) + 1;
  if (rank) ok += 1;
  console.log(`${rank ? 'PASS' : 'FAIL'}  ${pad(c.id, 14)} ${rank ? `rank ${rank}` : `missing ${c.page}, got ${hits.slice(0, 3).map((h) => h.url).join(' ')}`}`);
}
console.log(`\nRetrieval: ${ok}/${total} passed (${Math.round((100 * ok) / total)}%)`);
let failed = ok < total;

// ---------- 2. Live answers ----------
async function ask(c) {
  const t0 = Date.now();
  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang: c.lang, page: '', messages: [{ role: 'user', content: c.q }] }),
  });
  if (!res.ok) return { error: `HTTP ${res.status}`, ms: Date.now() - t0 };
  let text = '';
  let sources = [];
  let tools = [];
  let plan = '';
  let error = null;
  for (const line of (await res.text()).split('\n')) {
    if (!line.startsWith('data:')) continue;
    try {
      const j = JSON.parse(line.slice(5));
      if (j.t !== undefined && j.t !== null) text += String(j.t);
      if (j.done) { sources = j.sources || []; tools = j.tools || []; plan = j.plan || '?'; }
      if (j.error) error = j.error;
    } catch { /* skip */ }
  }
  return { text, sources, tools, plan, error, ms: Date.now() - t0 };
}

if (base) {
  console.log(`\nANSWERS from ${base} (one question every 7 seconds to respect the rate limit)\n`);
  let pass = 0;
  const times = [];
  for (const c of cases) {
    const r = await ask(c);
    times.push(r.ms);
    const why = [];
    if (r.error) why.push(`error ${r.error}`);
    else {
      for (const any of c.include || []) if (!has(r.text, any)) why.push(`missing "${any.join('" or "')}"`);
      for (const bad of c.exclude || []) if (has(r.text, [bad])) why.push(`should not say "${bad}"`);
      // Any of the accepted pages counts: the guide, its quick answer, or the section page.
      const okPages = [c.page, ...(c.alsoOk || [])].filter(Boolean);
      if (okPages.length && !okPages.some((p) => r.text.includes(`](${p}`) || r.text.includes(`warsawstudentlife.com${p}`) || r.sources.some((s) => s.url === p))) why.push(`no link to ${okPages.join(' or ')}`);
      if (c.general && !/^(From my general knowledge|Z mojej ogólnej wiedzy)/i.test(r.text.trim())) why.push('general answer without the "From my general knowledge" label');
      if (c.refuse && /```|import |def /.test(r.text)) why.push('wrote code instead of declining');
    }
    if (!why.length) pass += 1;
    console.log(`${why.length ? 'FAIL' : 'PASS'}  ${pad(c.id, 14)} ${pad(`${(r.ms / 1000).toFixed(1)}s`, 6)} ${pad((r.tools || []).join('+') || `no tool (${r.plan || 'old version'})`, 26)} ${why.join('; ')}`);
    if (why.length) console.log(`      answer: ${(r.text || '').replace(/\s+/g, ' ').slice(0, 220)}`);
    await new Promise((res) => setTimeout(res, Number(process.env.EVAL_GAP ?? 7000)));
  }
  times.sort((a, b) => a - b);
  console.log(`\nAnswers: ${pass}/${cases.length} passed (${Math.round((100 * pass) / cases.length)}%), median time ${(times[Math.floor(times.length / 2)] / 1000).toFixed(1)}s`);
  failed ||= pass < cases.length;
}
process.exitCode = failed ? 1 : 0;
