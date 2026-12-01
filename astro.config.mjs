// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // shortcut: dominio provisional; cambiarlo al publicar (canonical y og:image dependen de él).
  site: 'https://mael.pages.dev',
  build: { inlineStylesheets: 'never' }, // CSP sin 'unsafe-inline'
  vite: { build: { assetsInlineLimit: 0 } },
});
