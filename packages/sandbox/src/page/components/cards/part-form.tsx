import { cn } from '#page/utils/cn';
import { type Change, findTwin, listFields, nameRow, removePart } from '#page/utils/parts';
import { type Card, type CardMessage, type Edit, readPart } from '#shared/card';

import { AddPart } from './add-part';
import { PartActions } from './part-actions';
import { PartField } from './part-field';

type Props = {
  card: Card;
  message: CardMessage;
  path: string;
  isHidden: boolean;
  onEdit: (edit: Edit) => void;
  onChange: (change: Change) => void;
};

export function PartForm({ card, message, path, isHidden, onEdit, onChange }: Readonly<Props>) {
  const fields = listFields(message, path);
  const given = card.values?.map((value) => `{{${value}}}`).join(', ');

  return (
    <form
      class={cn(
        isHidden && 'max-lg:hidden',
        'min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 lg:w-64 lg:flex-none',
      )}
      onSubmit={(event) => event.preventDefault()}
    >
      <fieldset class="grid gap-3 pb-1" disabled={Boolean(card.readOnly)} aria-label="Picked part">
        <div class="flex min-h-11 items-center justify-between gap-2 lg:min-h-8">
          <h3 class="font-semibold">{nameRow(message, path)}</h3>
          {removePart(message, path) && (
            <PartActions message={message} path={path} onChange={onChange} />
          )}
        </div>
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
        <AddPart
          key={path}
          message={message}
          path={path}
          onAdd={(place, kind) =>
            onChange({ edit: { type: 'add', path: place, kind }, path: place })
          }
        />
      </fieldset>
    </form>
  );
}
