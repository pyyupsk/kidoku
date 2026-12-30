import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The tests then run src of kidoku, and not dist.
  resolve: {
    alias: [
      { find: /^kidoku$/, replacement: `${import.meta.dirname}/../kidoku/src/bot.ts` },
      { find: /^kidoku\/(\w+)$/, replacement: `${import.meta.dirname}/../kidoku/src/$1.ts` },
    ],
  },
  test: { setupFiles: './tests/setup.ts' },
  plugins: [
    cloudflareTest({
      config: true,
      miniflare: {
        bindings: { LINE_CHANNEL_ACCESS_TOKEN: 'token', LINE_CHANNEL_SECRET: 'secret' },
      },
    }),
  ],
});
