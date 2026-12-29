import { IconPlus } from '@tabler/icons-preact';
import { useState } from 'preact/hooks';

import { Segments } from '#components/segments';
import { listNewParts, listPlaces, TITLES } from '#page/parts';
import type { CardMessage, NewPart } from '#shared/card';

type Props = {
  message: CardMessage;
  path: string;
  onAdd: (place: string, kind: NewPart) => void;
};

export const SMALL_BUTTON =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-soft px-3 text-note disabled:text-muted lg:min-h-8';

export function AddPart({ message, path, onAdd }: Readonly<Props>) {
  const places = listPlaces(message, path);
  const [wanted, setWanted] = useState<string>();
  const place = places.find(({ label }) => label === wanted) ?? places[0];

  if (!place) {
    return null;
  }

  return (
    <div class="grid gap-2 border-t border-line pt-4" role="group" aria-labelledby="add-part">
      <h3 id="add-part" class="text-note text-muted">
        Add a part{places.length === 1 && `: ${place.label.toLowerCase()}`}
      </h3>
      {places.length > 1 && (
        <Segments
          options={places.map(({ label }) => ({ name: label, value: label }))}
          value={place.label}
          onChange={setWanted}
        />
      )}
      <div class="flex flex-wrap gap-2">
        {listNewParts(message, place.path).map((kind) => (
          <button
            key={kind}
            type="button"
            class={SMALL_BUTTON}
            aria-label={`Add ${TITLES[kind]?.toLowerCase()}`}
            onClick={() => onAdd(place.path, kind)}
          >
            <IconPlus size={16} aria-hidden="true" />
            {TITLES[kind]}
          </button>
        ))}
      </div>
    </div>
  );
}
