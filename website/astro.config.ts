import { fonts } from '@pyyupsk/vite-fonts/astro';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

import { codeFrame } from './src/lib/code-frame.ts';

export default defineConfig({
  integrations: [
    fonts({
      // Never changes the font of a page that already shows. A late font waits for the next page.
      display: 'optional',
      families: {
        sans: { family: 'Figtree', weights: ['variable'], adjustFontFallback: true },
      },
    }),
  ],
  prefetch: { prefetchAll: true },
  markdown: { shikiConfig: { theme: 'css-variables', transformers: [codeFrame] } },
  vite: { plugins: [tailwindcss()] },
});
