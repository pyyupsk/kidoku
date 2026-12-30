import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'kidoku-website',
    compatibilityDate: '2026-12-17',
    assets: { notFoundHandling: '404-page' },
    domains: ['kidoku.fasu.dev'], // so there is no copy at workers.dev
  },
});
