import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: 'src/sandbox.ts',
  dts: true,
  fixedExtension: false,
  platform: 'node',
});
