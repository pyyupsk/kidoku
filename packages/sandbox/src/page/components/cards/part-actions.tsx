import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-preact';

import { Button } from '#components/ui/button';
import { type Change, movePart, removePart } from '#page/utils/parts';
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
        <Button
          key={label}
          shape="icon"
          aria-label={label}
          aria-keyshortcuts={keys}
          disabled={!change}
          onClick={() => change && onChange(change)}
        >
          <Icon size={16} aria-hidden="true" />
        </Button>
      ))}
    </div>
  );
}
