import { IconPlus } from '@tabler/icons-preact';
import { useState } from 'preact/hooks';

import { Button } from '#components/ui/button';
import { Segments } from '#components/ui/segments';
import { listNewParts, listPlaces, TITLES } from '#page/utils/parts';
import type { CardMessage, NewPart } from '#shared/card';

type Props = {
  message: CardMessage;
  path: string;
  onAdd: (place: string, kind: NewPart) => void;
};

export function AddPart({ message, path, onAdd }: Readonly<Props>) {
  const places = listPlaces(message, path);
  const [wanted, setWanted] = useState<string>();
  const place = places.find(({ label }) => label === wanted) ?? places[0];

  if (!place) {
    return null;
  }

  return (
    <fieldset class="grid min-w-0 gap-2 border-t border-line pt-4" aria-labelledby="add-part">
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
          <Button
            key={kind}
            aria-label={`Add ${TITLES[kind]?.toLowerCase()}`}
            onClick={() => onAdd(place.path, kind)}
          >
            <IconPlus size={16} aria-hidden="true" />
            {TITLES[kind]}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
