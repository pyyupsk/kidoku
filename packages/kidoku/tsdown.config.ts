import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/bot.ts', 'src/card.ts', 'src/handoff.ts'],
  deps: { neverBundle: ['cloudflare:workers'] },
  dts: true,
  fixedExtension: false,
  platform: 'neutral',
});
