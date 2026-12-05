# Warsaw Student Life

Clear, sourced guidance for international students in Warsaw. By TRUST777.
Live at https://warsawstudentlife.com (English) and https://warsawstudentlife.com/pl/ (Polish).

## How it works

```
content/*.json  ->  scripts/generate.mjs  ->  pages/*.html  ->  vite build  ->  dist/  ->  Cloudflare Worker
```

- `content/site.json`: site name, menu order and every button or label, in English and Polish.
- `content/topics.json`: the four top tabs (Documents, Health, Scholarships, Free help) and their official links.
- `content/guides/*.json`: one file per step-by-step guide. Every step lists its sources, and `lastChecked` shows on the page.
- `content/directories/*.json`: the directories (housing, residence card agencies, places to visit). Add a row to add a place; the page, counts and filters update on the next build.
- `content/images.json`: photo sizes and alt text (English and Polish). Photos live in `public/img/`.
- `src/`: the Worker (`worker.js`), styles and the small script for the slider and phone menu.
- `pages/` and `dist/` are generated. Never edit them by hand; they are not in Git.

## Commands (PowerShell)

```
npm install --force     # once, or after package.json changes
npm run build           # generate pages + build dist/ + sitemap.xml
npm run preview         # build, then run the real Worker locally at http://localhost:8787
```

Cloudflare builds and deploys automatically after every `git push` to `main`.

## The map (/map/)

The map page appears once `content/geo.json` has coordinates. After you add or change an address in
`content/directories/*.json`, run this on your own computer (it needs internet, about 1 second per new place):

```
node scripts/geocode.mjs
```

It only looks up places that are new, saves them in `content/geo.json`, and prints `MISS` for any address it
could not find. Commit `content/geo.json` with the rest. To fix a wrong pin, edit its numbers in that file
(latitude, longitude; copy them from Google Maps by right-clicking the place).

## Install as an app (PWA)

`public/manifest.webmanifest` makes the site installable. `src/sw.js` is the offline helper: after each build,
`scripts/sw.mjs` copies it to `dist/sw.js` and saves the home page, First 30 days, every guide and the offline
page for use without internet. Pages a visitor opens are saved too. Nothing to do by hand.

## AI assistant: tests, tools and dashboard

```
npm run eval        # retrieval test, offline, 1 second: is the right page found for each question?
npm run eval:live   # asks the live assistant every question in evals/cases.json and checks the answers
```

When a student gets a wrong answer, add the question to `evals/cases.json` and run the tests after each change.

The assistant plans with tool calling first (`search_site`, `find_places` in `src/chat.js`). Set `"TOOLS": "off"`
in `wrangler.jsonc` to switch back to plain search. Every request goes through Cloudflare AI Gateway
(`"AI_GATEWAY": "default"`): see questions, speed and cost in the dashboard under AI > AI Gateway.

## Adding a guide

1. Copy `content/guides/pesel.json` to a new file and change the text in both `en` and `pl`.
2. Add its slug to the right topic's `guides` list in `content/topics.json`.
3. Every fact needs a source in `sources`, and update `lastChecked` when you check them.
