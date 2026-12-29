import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-preact';

import { listFields, nameRow } from '#page/parts';
import { type Card, type CardMessage, type Edit, readPart, splitPath } from '#shared/card';

import { PartField } from './part-field';

type Props = {
  card: Card;
  message: CardMessage;
  path: string;
  onEdit: (edit: Edit) => void;
  onPick: (path: string) => void;
};

const button =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-soft px-3 text-note disabled:text-muted lg:min-h-8';

export function PartForm({ card, message, path, onEdit, onPick }: Readonly<Props>) {
  const fields = listFields(message, path);
  const { parent, key } = splitPath(path);
  const siblings = readPart(message, parent);
  const index = Number(key);

  const move = (by: 1 | -1) => {
    onEdit({ type: 'move', path, by });
    onPick(`${parent}/${index + by}`);
  };

  return (
    <form
      class="lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:px-1"
      onSubmit={(event) => event.preventDefault()}
    >
      <fieldset class="grid gap-3" disabled={Boolean(card.readOnly)}>
        <legend class="pb-2 font-semibold">{nameRow(message, path)}</legend>
        {fields.length === 0 && (
          <p class="text-note text-muted">This part has nothing to change here.</p>
        )}
        {fields.map((field) => (
          <PartField
            key={`${path}/${field.key}`}
            field={field}
            value={readPart(message, `${path}/${field.key}`)}
            isLocked={card.locked?.includes(`${path}/${field.key}`) ?? false}
            onChange={(value) => onEdit({ type: 'set', path: `${path}/${field.key}`, value })}
          />
        ))}
        {Array.isArray(siblings) && (
          <div class="flex flex-wrap gap-2 pt-1">
            <button type="button" class={button} disabled={index === 0} onClick={() => move(-1)}>
              <IconArrowUp size={16} aria-hidden="true" />
              Move up
            </button>
            <button
              type="button"
              class={button}
              disabled={index === siblings.length - 1}
              onClick={() => move(1)}
            >
              <IconArrowDown size={16} aria-hidden="true" />
              Move down
            </button>
            <button
              type="button"
              class={button}
              onClick={() => {
                onEdit({ type: 'remove', path });
                onPick(splitPath(parent).parent);
              }}
            >
              <IconTrash size={16} aria-hidden="true" />
              Delete
            </button>
          </div>
        )}
      </fieldset>
    </form>
  );
}
