import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-preact';

import { findTwin, listFields, nameRow } from '#page/parts';
import { type Card, type CardMessage, type Edit, readPart, splitPath } from '#shared/card';

import { AddPart, SMALL_BUTTON } from './add-part';
import { PartField } from './part-field';

type Props = {
  card: Card;
  message: CardMessage;
  path: string;
  onEdit: (edit: Edit) => void;
  onPick: (path: string) => void;
};

export function PartForm({ card, message, path, onEdit, onPick }: Readonly<Props>) {
  const fields = listFields(message, path);
  const { parent, key } = splitPath(path);
  const siblings = readPart(message, parent);
  const index = Number(key);
  const given = card.values?.map((value) => `{{${value}}}`).join(', ');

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
            onChange={(value) => {
              const target = `${path}/${field.key}`;
              onEdit({
                type: 'set',
                path: target,
                value,
                also: findTwin(message, target, card.locked),
              });
            }}
          />
        ))}
        {fields.some(({ kind, key: name }) => kind === 'long' || name === 'action/label') && (
          <p class="text-xs/relaxed text-muted">
            Write {'{{name}}'} where your bot gives a value.
            {given && ` This card already gets ${given}.`}
          </p>
        )}
        {Array.isArray(siblings) && (
          <div class="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              class={SMALL_BUTTON}
              disabled={index === 0}
              onClick={() => move(-1)}
            >
              <IconArrowUp size={16} aria-hidden="true" />
              Move up
            </button>
            <button
              type="button"
              class={SMALL_BUTTON}
              disabled={index === siblings.length - 1}
              onClick={() => move(1)}
            >
              <IconArrowDown size={16} aria-hidden="true" />
              Move down
            </button>
            <button
              type="button"
              class={SMALL_BUTTON}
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
        <AddPart
          message={message}
          path={path}
          onAdd={(place, kind) => {
            onEdit({ type: 'add', path: place, kind });
            onPick(place);
          }}
        />
      </fieldset>
    </form>
  );
}
