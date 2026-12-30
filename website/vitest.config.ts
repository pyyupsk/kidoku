import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { testTimeout: 20_000, hookTimeout: 30_000 },
});
