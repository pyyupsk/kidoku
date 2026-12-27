import { useEffect, useReducer, useState } from 'preact/hooks';

import type { ChatMessage } from '#utils/message';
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

    return () => events.close();
  }, []);

  return { state, change, status };
}
