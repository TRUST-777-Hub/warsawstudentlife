// AI helper: answers fixed questions about one guide, using only that guide's text.
// Answers are cached per guide version, so most clicks never reach the AI model.
import { VERSION, GUIDES } from './ai-guides.gen.js';

const MODELS = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.1-8b-instruct-fp8-fast']; // second one is a fallback
const CACHE_DAYS = 30;

const TASKS = {
  simple: 'Explain this guide in simple words for a new international student. Write 4 to 6 short sentences.',
  need: 'List what the student needs to have, prepare or bring, based only on this guide. Use a short bullet list.',
  mistakes: 'List the most common mistakes to avoid, based only on the warnings, tips and steps in this guide. Use a short bullet list.',
};
const LANG_NAME = { en: 'English', pl: 'Polish' };

function systemPrompt(lang) {
  return [
    'You are the helper on Warsaw Student Life, a website for international students in Warsaw.',
    'Answer ONLY with information found in the GUIDE text. Never add facts, fees, dates, phone numbers or rules that are not in the GUIDE.',
    'If the GUIDE does not cover something, leave it out.',
    `Write in ${LANG_NAME[lang]}. Use plain text only: no headings, no bold, no emojis. For lists start each line with "- ".`,
    'Keep the whole answer under 120 words.',
  ].join(' ');
}

function cleanAnswer(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/g, '')
    .replace(/\*\*/g, '')
    .replace(/^#+\s*/gm, '')
    .replace(/^\s*[*•]\s+/gm, '- ')
    .trim()
    .slice(0, 1500);
}

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra } });

export async function handleAsk(request, env, ctx) {
  if (request.method !== 'POST') return json({ error: 'method' }, 405, { Allow: 'POST' });

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const { guide, lang, action } = body || {};
  if (!GUIDES[guide] || !LANG_NAME[lang] || !TASKS[action]) return json({ error: 'bad_request' }, 400);

  // 1. Cached answer? Same guide + language + question = same answer, no AI call.
  const cache = caches.default;
  const cacheKey = new Request(`https://warsawstudentlife.com/__ask/${VERSION}/${guide}/${lang}/${action}`);
  const hit = await cache.match(cacheKey);
  if (hit) return json(await hit.json());

  // 2. Rate limit per visitor (only for uncached answers).
  if (env.ASK_LIMIT) {
    const ip = request.headers.get('CF-Connecting-IP') || 'local';
    const { success } = await env.ASK_LIMIT.limit({ key: ip });
    if (!success) return json({ error: 'limit' }, 429);
  }

  // 3. Ask the model.
  let answer;
  try {
    if (env.AI_MOCK === '1') {
      answer = lang === 'pl'
        ? 'To jest testowa odpowiedź.\n- Pierwszy punkt\n- Drugi punkt'
        : 'This is a test answer.\n- First point\n- Second point';
    } else {
      const messages = [
        { role: 'system', content: systemPrompt(lang) },
        { role: 'user', content: `GUIDE:\n${GUIDES[guide][lang]}\n\nTASK: ${TASKS[action]}` },
      ];
      for (const model of MODELS) {
        try {
          const result = await env.AI.run(model, { messages, max_tokens: 400, temperature: 0.2 });
          answer = cleanAnswer(result?.response ?? result?.choices?.[0]?.message?.content);
          if (answer) break;
        } catch (err) {
          console.log('ask model error', model, err && err.message);
        }
      }
    }
  } catch (err) {
    console.log('ask error', err && err.message);
    return json({ error: 'busy' }, 503);
  }
  if (!answer) return json({ error: 'busy' }, 503);

  const data = { answer };
  if (env.AI_MOCK !== '1') {
    ctx.waitUntil(cache.put(cacheKey, json(data, 200, { 'Cache-Control': `public, max-age=${CACHE_DAYS * 86400}` })));
  }
  return json(data);
}
