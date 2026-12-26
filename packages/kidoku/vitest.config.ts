import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The example then tests src, and not dist.
  resolve: {
    alias: {
      'kidoku/handoff': `${import.meta.dirname}/src/handoff.ts`,
      kidoku: `${import.meta.dirname}/src/bot.ts`,
    },
  },
  test: { setupFiles: './tests/setup.ts' },
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        bindings: {
          LINE_CHANNEL_ACCESS_TOKEN: 'token',
          LINE_CHANNEL_SECRET: 'secret',
          STAFF_GROUP: 'C-staff',
        },
      },
    }),
  ],
});
