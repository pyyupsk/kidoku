import { useEffect, useState } from 'preact/hooks';

// A phone shows the chat or the calls. A wide screen shows both.
const PAGES = ['chat', 'calls', 'cards'] as const;

function decode(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return ''; // someone can write any address
  }
}

// `name` is the open card, such as order.ts/orderCard, or the id of the open chat.
export function readRoute(hash: string) {
  const [, first, ...rest] = hash.split('/');
  const page = PAGES.find((known) => known === first) ?? 'chat';

  return { page, name: decode(rest.join('/')) };
}

// The address keeps the open page, so Back and a reload work.
export function useRoute() {
  const [route, setRoute] = useState(() => readRoute(location.hash));

  useEffect(() => {
    const handleChange = () => setRoute(readRoute(location.hash));
    window.addEventListener('hashchange', handleChange);
    handleChange(); // the address can change between the first draw and this effect

    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  function go(page: (typeof PAGES)[number], name = '') {
    location.hash = ['', page, ...name.split('/').filter(Boolean).map(encodeURIComponent)].join(
      '/',
    );
    setRoute(readRoute(location.hash)); // the event comes later than the next frame
  }

  return { route, go };
}
