import { randomBytes } from 'node:crypto';

import type { Plugin } from 'vite';

import { isCode } from '#server/cards/load';
import { createHook, startLine } from '#server/line';
import { createRoutes } from '#server/routes';
import { createChats } from '#shared/chats';

const HOOK = 'virtual:kidoku-sandbox';

/**
 * A Vite plugin that acts as LINE while you develop. Run `cf dev` and open `/sandbox` to chat with
 * your bot in the browser. It catches each call to LINE, so nothing goes to your real account, and
 * it adds nothing to the code that you deploy.
 *
 * @example
 * ```ts
 * export default defineConfig({ plugins: [cloudflare(), sandbox()] });
 * ```
 *
 * @param options - The settings of the sandbox.
 * @param options.webhook - The path of the webhook in your app. The default is `/webhook`.
 */
export function sandbox({ webhook = '/webhook' }: { webhook?: string } = {}): Plugin {
  const chats = createChats();
  const ids = {
    // New for each start, so the bot does not remember a chat that the page no longer shows.
    customer: `U${randomBytes(16).toString('hex')}`,
    // The same after each start, so it can stay in .dev.vars as the group of the staff.
    group: `C${'0'.repeat(31)}1`,
  };
  let address = '';

  return {
    name: 'kidoku-sandbox',
    apply: 'serve',
    async config() {
      address = await startLine(chats);
    },
    resolveId: (id) => (id === HOOK ? `\0${HOOK}` : undefined),
    load: (id) => (id === `\0${HOOK}` ? createHook(address) : undefined),
    transform(code, id) {
      const isWorker = this.environment.name !== 'client';

      return isWorker && isCode(id) && !id.includes('/node_modules/')
        ? { code: `import '${HOOK}';${code}`, map: null }
        : undefined;
    },
    configureServer(server) {
      const printUrls = server.printUrls.bind(server);
      server.printUrls = () => {
        printUrls();
        server.config.logger.info(
          `  ➜  Sandbox: ${new URL('/sandbox', server.resolvedUrls?.local[0]).href}`,
        );
      };
      const answer = createRoutes(server, { chats, ids, webhook });
      server.middlewares.use('/sandbox', (request, response, next) => {
        void answer(request, response, next);
      });
    },
  };
}
