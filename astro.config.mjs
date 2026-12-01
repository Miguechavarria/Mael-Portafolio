// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  // GitHub Pages del repo Miguechavarria/Mael-Portafolio (sirve en una subruta).
  site: 'https://miguechavarria.github.io',
  base: '/Mael-Portafolio/',
  build: { inlineStylesheets: 'never' }, // CSP sin 'unsafe-inline'
  vite: { build: { assetsInlineLimit: 0 } },
});
