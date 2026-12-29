import { fonts } from '@pyyupsk/vite-fonts/astro';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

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
  vite: { plugins: [tailwindcss()] },
});
