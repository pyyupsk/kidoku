import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/page',
  base: '/sandbox/',
  publicDir: false,
  plugins: [tailwindcss()],
  build: {
    outDir: '../../dist/page',
    emptyOutDir: true,
    target: 'esnext', // an older target replaces light-dark(), which the light chat needs
    modulePreload: false,
    license: { fileName: 'license.md' }, // the page holds the code of its libraries
    rolldownOptions: {
      output: { entryFileNames: 'page.js', assetFileNames: 'page[extname]' },
    },
  },
});
