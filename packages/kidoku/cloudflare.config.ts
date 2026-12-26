import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './example/worker.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'kidoku-example',
    compatibilityDate: '2026-12-17',
    entrypoint,
    env: {
      LINE_CHANNEL_ACCESS_TOKEN: bindings.secret(),
      LINE_CHANNEL_SECRET: bindings.secret(),
      STAFF_GROUP: bindings.secret(),
    },
    exports: {
      Inbox: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
