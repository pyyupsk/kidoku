import { useLayoutEffect } from 'preact/hooks';

type Actions = Record<string, () => void>;

const isField = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches('input, textarea, select, option');

// The name of a key, such as mod+shift+z. A Thai keyboard gives another letter, so its place counts.
function readKeys({ key, code, ctrlKey, metaKey, altKey, shiftKey }: KeyboardEvent) {
  const letter = /^[ -~]$/.test(key) ? key : code.replace('Key', '');

  return [
    (ctrlKey || metaKey) && 'mod',
    altKey && 'alt',
    shiftKey && 'shift',
    (key.length > 1 ? key : letter).toLowerCase(),
  ]
    .filter(Boolean)
    .join('+');
}

// Runs an action for its keys. Only the ones with `mod` also work while someone writes in a field.
export function useKeys(actions: Actions) {
  // An effect after the paint is too late for someone who types fast.
  useLayoutEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const keys = readKeys(event);
      const action = actions[keys];

      if (event.defaultPrevented || event.isComposing) {
        return;
      }

      if (isField(event.target) && !keys.startsWith('mod')) {
        if (keys === 'escape' && event.target instanceof HTMLElement) {
          event.target.blur();
        }
      } else if (action) {
        event.preventDefault();
        action();
      }
    };

    window.addEventListener('keydown', handleKey);

    return () => window.removeEventListener('keydown', handleKey);
  }, [actions]);
}
