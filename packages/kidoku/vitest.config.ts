import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true }, // the example then tests src, and not dist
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
