// Warsaw Student Life: the Worker in front of the static site.
// Jobs: send www to the main domain, add security headers, answer /api/health, /api/chat (AI assistant) and /api/feedback.
import { handleChat, handleFeedback } from './chat.js';
import { handleCommunity } from './community.js';

const SITE = 'https://warsawstudentlife.com';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; style-src 'self'; font-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://static.cloudflareinsights.com https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src 'self' https://cloudflareinsights.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

function withSecurityHeaders(response) {
  const res = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.headers.set(name, value);
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // 1. One address only: www.warsawstudentlife.com -> warsawstudentlife.com (better for SEO)
    if (url.hostname.startsWith('www.')) {
      return Response.redirect(SITE + url.pathname + url.search, 301);
    }

    // 2. A tiny API endpoint to prove the Worker runs. The assistant and logins come later.
    if (url.pathname === '/api/health') {
      return withSecurityHeaders(
        Response.json({ ok: true, site: 'warsawstudentlife.com', time: new Date().toISOString() }),
      );
    }

    // 3. The AI assistant (chat widget on every page)
    if (url.pathname === '/api/chat') return withSecurityHeaders(await handleChat(request, env, ctx));
    if (url.pathname === '/api/feedback') return withSecurityHeaders(await handleFeedback(request));

    // 3b. Community: tips, events, room prices (database), plus the private approval page's API
    if (url.pathname.startsWith('/api/community/')) return withSecurityHeaders(await handleCommunity(request, env));

    // 4. Everything else: the built pages from dist/
    const res = withSecurityHeaders(await env.ASSETS.fetch(request));
    // The offline helper must never be stale, or phones would keep an old copy of the site.
    if (url.pathname === '/sw.js') res.headers.set('Cache-Control', 'no-cache');
    return res;
  },
};
