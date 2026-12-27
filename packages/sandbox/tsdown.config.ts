import { defineConfig } from 'tsdown';

export default defineConfig([
  { entry: 'src/sandbox.ts', dts: true, fixedExtension: false, platform: 'node' },
  {
    entry: 'src/page/page.ts',
    outDir: 'dist/page',
    platform: 'browser',
    dts: false,
    clean: false,
    copy: ['src/page/index.html', 'src/page/page.css'],
  },
]);
