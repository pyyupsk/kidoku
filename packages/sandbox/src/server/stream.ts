import type { IncomingMessage, ServerResponse } from 'node:http';

import type { ViteDevServer } from 'vite';

import type { Chats } from '#shared/chats';
import type { People, ServerEvent } from '#shared/protocol';

import { isCode, loadCards } from './cards/load';

// An editor can still write the file, or save more files, after the first change.
const SAVE_TIME = 100;

const print = ({ name, data }: ServerEvent) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;

// Sends the page all that happened, and then each new event, until the page closes.
export function openStream(
  { config, watcher }: ViteDevServer,
  { chats, ids }: { chats: Chats; ids: People },
  request: IncomingMessage,
  response: ServerResponse,
) {
  const emit = (event: ServerEvent) => response.write(print(event));

  response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
  emit({ name: 'people', data: ids });
  chats.list().forEach(emit);
  emit({ name: 'ready', data: {} });

  const stop = chats.watch(emit);
  let latest = 0;
  let timer: NodeJS.Timeout | undefined;

  async function sendCards() {
    latest += 1;
    const turn = latest;
    const data = await loadCards(config);

    // An older run can end after a newer one.
    if (turn === latest) {
      emit({ name: 'cards', data });
    }
  }

  const handleFile = (_: string, file: string) => {
    if (isCode(file)) {
      clearTimeout(timer);
      timer = setTimeout(() => void sendCards(), SAVE_TIME);
    }
  };

  watcher.on('all', handleFile);
  void sendCards();
  request.on('close', () => {
    stop();
    clearTimeout(timer);
    watcher.off('all', handleFile);
  });
}
