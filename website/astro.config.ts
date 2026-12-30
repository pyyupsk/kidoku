import sitemap from '@astrojs/sitemap';
import { fonts } from '@pyyupsk/vite-fonts/astro';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

import { codeFrame } from './src/lib/code-frame.ts';

export default defineConfig({
  site: 'https://kidoku.fasu.dev',
  integrations: [
    fonts({
      // Never changes the font of a page that already shows. A late font waits for the next page.
      display: 'optional',
      families: {
        sans: { family: 'Figtree', weights: ['variable'], adjustFontFallback: true },
      },
    }),
    sitemap({ filter: (page) => new URL(page).pathname !== '/sandbox/' }),
  ],
  prefetch: { prefetchAll: true },
  markdown: { shikiConfig: { theme: 'css-variables', transformers: [codeFrame] } },
  vite: { plugins: [tailwindcss()] },
});
