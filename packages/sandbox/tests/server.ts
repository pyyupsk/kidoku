import { rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { cloudflare } from '@cloudflare/vite-plugin';
import { sandbox } from '@kidoku/sandbox';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('bot', import.meta.url));
const secrets = `${root}/.dev.vars`;

// Runs the bot with the built plugin, because only the build has the page.
export async function startBot() {
  await writeFile(secrets, 'LINE_CHANNEL_ACCESS_TOKEN=token\nLINE_CHANNEL_SECRET=sandbox\n');
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    server: { port: 0 },
    plugins: [cloudflare({ persistState: false }), sandbox()],
  });
  await server.listen();

  return {
    findUrl: (path: string) => new URL(path, server.resolvedUrls?.local[0]).href,
    async stop() {
      await server.close();
      await rm(secrets);
    },
  };
}
