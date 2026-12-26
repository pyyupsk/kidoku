import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: 'src/bot.ts',
  deps: { neverBundle: ['cloudflare:workers'] },
  dts: true,
  fixedExtension: false,
  platform: 'neutral',
});
