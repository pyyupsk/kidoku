import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/bot.ts', 'src/card.ts', 'src/handoff.ts'],
  deps: {
    neverBundle: ['cloudflare:workers'],
    onlyBundle: ['@line/bot-sdk'],
    dts: { alwaysBundle: ['@line/bot-sdk'] }, // so the users do not install 7 MB for its types
  },
  copy: { from: 'node_modules/@line/bot-sdk/LICENSE', to: 'dist', rename: 'line-bot-sdk.LICENSE' },
  dts: true,
  fixedExtension: false,
  platform: 'neutral',
});
