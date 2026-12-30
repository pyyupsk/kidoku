import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-preact';

import { Button } from '#components/ui/button';
import { useKeys } from '#page/hooks/useKeys';
import { type Change, movePart, removePart } from '#page/utils/parts';
import type { CardMessage } from '#shared/card';

type Props = { message: CardMessage; path: string; onChange: (change: Change) => void };

// These stay at the same place for each part, so someone can move a part many times.
export function PartActions({ message, path, onChange }: Readonly<Props>) {
  const actions = [
    {
      label: 'Move up',
      keys: ['alt+arrowup'],
      shortcut: 'Alt+ArrowUp',
      Icon: IconArrowUp,
      change: movePart(message, path, -1),
    },
    {
      label: 'Move down',
      keys: ['alt+arrowdown'],
      shortcut: 'Alt+ArrowDown',
      Icon: IconArrowDown,
      change: movePart(message, path, 1),
    },
    {
      label: 'Delete',
      keys: ['delete', 'backspace'],
      shortcut: 'Delete',
      Icon: IconTrash,
      change: removePart(message, path),
    },
  ];

  useKeys(
    Object.fromEntries(
      actions.flatMap(({ keys, change }) =>
        keys.map((name) => [name, () => change && onChange(change)]),
      ),
    ),
  );

  return (
    <div class="flex gap-1">
      {actions.map(({ label, shortcut, Icon, change }) => (
        <Button
          key={label}
          shape="icon"
          aria-label={label}
          aria-keyshortcuts={shortcut}
          disabled={!change}
          onClick={() => change && onChange(change)}
        >
          <Icon size={16} aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}
