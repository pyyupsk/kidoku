import { useEffect, useReducer, useState } from 'preact/hooks';

import { empty, reduce } from '#page/utils/state';
import type { ServerEvent } from '#shared/protocol';

export type Status = 'connecting' | 'connected' | 'lost';

const NAMES = Object.keys({
  people: true,
  message: true,
  call: true,
  problem: true,
  cards: true,
  ready: true,
} satisfies Record<ServerEvent['name'], true>) as ServerEvent['name'][];

export function useChats() {
  const [state, change] = useReducer(reduce, empty);
  const [status, setStatus] = useState<Status>('connecting');

  useEffect(() => {
    const events = new EventSource('/sandbox/events');
    // What the server sends again. It shows at once, so nothing moves while it comes.
    let early: ServerEvent[] | undefined;

    function take(event: ServerEvent) {
      // The server sends the people and all the messages again after each connection.
      if (event.name === 'people') {
        early = [];
      }

      if (event.name === 'ready') {
        early?.forEach(change);
        early = undefined;
      }

      if (early) {
        early.push(event);
      } else {
        change(event);
      }
    }

    events.addEventListener('open', () => setStatus('connected'));
    events.addEventListener('error', () => setStatus('lost'));

    for (const name of NAMES) {
      events.addEventListener(name, ({ data }: MessageEvent<string>) =>
        take({ name, data: JSON.parse(data) }),
      );
    }

    return () => events.close();
  }, []);

  return { state, change, status };
}
