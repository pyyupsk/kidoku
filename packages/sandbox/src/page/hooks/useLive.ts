import { useEffect, useState } from 'preact/hooks';

// Is true after a list with this name was on the screen, so only what comes later moves.
export function useLive(name?: string) {
  const [shown, setShown] = useState<string>();

  useEffect(() => {
    // The first frame draws the list. An effect alone can come before it.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setShown(name));
    });

    return () => cancelAnimationFrame(frame);
  }, [name]);

  return name !== undefined && shown === name;
}
