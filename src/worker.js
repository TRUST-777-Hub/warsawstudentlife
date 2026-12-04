// Warsaw Student Life: the Worker in front of the static site.
// Milestone 0 jobs: send www to the main domain, add security headers, answer /api/health.

const SITE = 'https://warsawstudentlife.com';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

function withSecurityHeaders(response) {
  const res = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.headers.set(name, value);
  return res;
}

export default {
  async fetch(request, env) {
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

    // 3. Everything else: the built pages from dist/
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },
};
