import { IconPlus } from '@tabler/icons-preact';

import { findPlace, listNewParts, TITLES } from '#page/parts';
import type { CardMessage, NewPart } from '#shared/card';

type Props = {
  message: CardMessage;
  path: string;
  onAdd: (place: string, kind: NewPart) => void;
};

export const SMALL_BUTTON =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-soft px-3 text-note disabled:text-muted lg:min-h-8';

export function AddPart({ message, path, onAdd }: Readonly<Props>) {
  const place = findPlace(message, path);

  if (!place) {
    return null;
  }

  const isInside = place.startsWith(`${path}/`);

  return (
    <div class="grid gap-2 border-t border-line pt-4" role="group" aria-labelledby="add-part">
      <h3 id="add-part" class="text-note text-muted">
        {isInside ? 'Add inside this part' : 'Add after this part'}
      </h3>
      <div class="flex flex-wrap gap-2">
        {listNewParts(message, place).map((kind) => (
          <button
            key={kind}
            type="button"
            class={SMALL_BUTTON}
            aria-label={`Add ${TITLES[kind]?.toLowerCase()}`}
            onClick={() => onAdd(place, kind)}
          >
            <IconPlus size={16} aria-hidden="true" />
            {TITLES[kind]}
          </button>
        ))}
      </div>
    </div>
  );
}
