import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: 'src/ai.ts',
  dts: true,
  fixedExtension: false,
  platform: 'neutral',
});
