import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-preact';

import { type Change, movePart, removePart } from '#page/parts';
import type { CardMessage } from '#shared/card';

type Props = { message: CardMessage; path: string; onChange: (change: Change) => void };

// These stay at the same place for each part, so someone can move a part many times.
export function PartActions({ message, path, onChange }: Readonly<Props>) {
  const actions = [
    {
      label: 'Move up',
      keys: 'Alt+ArrowUp',
      Icon: IconArrowUp,
      change: movePart(message, path, -1),
    },
    {
      label: 'Move down',
      keys: 'Alt+ArrowDown',
      Icon: IconArrowDown,
      change: movePart(message, path, 1),
    },
    { label: 'Delete', keys: 'Delete', Icon: IconTrash, change: removePart(message, path) },
  ];

  return (
    <div class="flex gap-1">
      {actions.map(({ label, keys, Icon, change }) => (
        <button
          key={label}
          type="button"
          class="grid size-11 place-items-center rounded-lg bg-soft disabled:text-muted disabled:opacity-50 lg:size-8"
          aria-label={label}
          aria-keyshortcuts={keys}
          disabled={!change}
          onClick={() => change && onChange(change)}
        >
          <Icon size={16} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
