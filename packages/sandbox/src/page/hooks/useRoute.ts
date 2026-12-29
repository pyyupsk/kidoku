import { useEffect, useState } from 'preact/hooks';

// `name` is the open card, such as order.ts/orderCard, or the id of the open chat.
type Route = { page: string; name: string };

function decode(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return ''; // someone can write any address
  }
}

export function readRoute(hash: string): Route {
  const [, page = '', ...rest] = hash.split('/');

  return { page, name: decode(rest.join('/')) };
}

// The address keeps the open page, so Back and a reload work.
export function useRoute() {
  const [route, setRoute] = useState(() => readRoute(location.hash));

  useEffect(() => {
    const handleChange = () => setRoute(readRoute(location.hash));
    window.addEventListener('hashchange', handleChange);

    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  function go(page: string, name = '') {
    location.hash = ['', page, ...name.split('/').filter(Boolean).map(encodeURIComponent)].join(
      '/',
    );
    setRoute(readRoute(location.hash)); // the event comes later than the next frame
  }

  return { route, go };
}
