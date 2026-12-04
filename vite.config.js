import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig } from 'vite';

// The pages are generated from content/*.json into pages/ by scripts/generate.mjs.
// Every HTML file found there becomes a real page in dist/ (good for Google).
const pagesDir = join(import.meta.dirname, 'pages');

function findHtml(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? findHtml(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : [],
  );
}

export default defineConfig({
  root: pagesDir,
  publicDir: join(import.meta.dirname, 'public'),
  server: { fs: { allow: [import.meta.dirname] } },
  build: {
    outDir: join(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: Object.fromEntries(
        findHtml(pagesDir).map((f) => [relative(pagesDir, f).replace(/\\/g, '/').replace(/\.html$/, ''), f]),
      ),
    },
  },
});
