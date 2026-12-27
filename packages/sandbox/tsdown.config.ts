import { defineConfig } from 'tsdown';

export default defineConfig([
  { entry: 'src/sandbox.ts', dts: true, fixedExtension: false, platform: 'node' },
  {
    entry: 'src/page/page.tsx',
    outDir: 'dist/page',
    platform: 'browser',
    dts: false,
    clean: false,
    copy: [
      'src/page/index.html',
      'src/page/page.css',
      // The page holds the code of Preact, so it needs its license.
      { from: 'node_modules/preact/LICENSE', to: 'dist/page', rename: 'preact-license.txt' },
    ],
  },
]);
