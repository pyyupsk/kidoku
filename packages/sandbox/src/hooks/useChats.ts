import { useEffect, useReducer, useState } from 'preact/hooks';

import type { Call } from '#utils/call';
import type { ChatMessage } from '#utils/message';
import type { Problem } from '#utils/problem';
import { empty, type People, reduce } from '#utils/state';

export function useChats() {
  const [state, change] = useReducer(reduce, empty);
  const [status, setStatus] = useState('Connecting');

  useEffect(() => {
    const events = new EventSource('/sandbox/events');
    events.addEventListener('open', () => setStatus('Connected'));
    events.addEventListener('error', () => setStatus('Not connected. Is `cf dev` running?'));

    // The server sends the people and all the messages again after each connection.
    events.addEventListener('people', ({ data }: MessageEvent<string>) =>
      change({ type: 'connect', ...(JSON.parse(data) as People) }),
    );
    events.addEventListener('message', ({ data }: MessageEvent<string>) =>
      change({ type: 'message', message: JSON.parse(data) as ChatMessage }),
    );
    events.addEventListener('call', ({ data }: MessageEvent<string>) =>
      change({ type: 'call', call: JSON.parse(data) as Call }),
    );
    events.addEventListener('problem', ({ data }: MessageEvent<string>) =>
      change({ type: 'problem', ...(JSON.parse(data) as { problem: Problem }) }),
    );

    return () => events.close();
  }, []);

  return { state, change, status };
}
