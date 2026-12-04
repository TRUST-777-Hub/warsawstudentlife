import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Each HTML file here becomes a real page in dist/ (good for Google).
export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        en: resolve(import.meta.dirname, 'index.html'),
        pl: resolve(import.meta.dirname, 'pl/index.html'),
        notFound: resolve(import.meta.dirname, '404.html'),
      },
    },
  },
});
