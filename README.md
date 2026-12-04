# Warsaw Student Life

Clear, sourced guidance for international students in Warsaw. By TRUST777.
Live at https://warsawstudentlife.com (English) and https://warsawstudentlife.com/pl/ (Polish).

## How it is built

| Part | Tool | Where |
|---|---|---|
| Pages | Vite + plain HTML/CSS/JS | `index.html`, `pl/index.html`, `src/styles/` |
| Design tokens | CSS variables | `src/styles/tokens.css` |
| Server code | Cloudflare Worker | `src/worker.js` |
| Hosting + domain | Cloudflare Workers static assets, Git-connected | `wrangler.jsonc` |
| SEO basics | robots, sitemap with hreflang, canonical, JSON-LD | `public/` and page `<head>` |

## Commands (Windows PowerShell)

```powershell
npm install --force   # install (always --force on this PC, Smart App Control)
npm run dev           # local preview at http://localhost:5173
npm run build         # build the site into dist/
```

Cloudflare builds and deploys automatically on every `git push` to `main`.

## Content rules

- Every legal or health fact links to an official source and shows a "last checked" date.
- No personal data about the author anywhere in the site, metadata or commits.
- No emojis or placeholder text on the live site.
