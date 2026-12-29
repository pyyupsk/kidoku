import { useEffect, useState } from 'preact/hooks';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/field';
import type { Place } from '#shared/message';

type Props = { onSend: (place: Place) => void };

const FIELDS = [
  { name: 'title', label: 'Name' },
  { name: 'address', label: 'Address' },
  { name: 'latitude', label: 'Latitude', most: 90 },
  { name: 'longitude', label: 'Longitude', most: 180 },
] as const;

const EMPTY = { title: '', address: '', latitude: '', longitude: '' };

const NOTES = {
  asking: 'Asking your browser where you are…',
  found: 'From your browser. Change it to be somewhere else.',
  missing: 'Your browser gave no location. Write one here.',
};

const isWithin = (text: string, most: number) =>
  text.trim() !== '' && Math.abs(Number(text)) <= most;

export function LocationForm({ onSend }: Readonly<Props>) {
  const [values, setValues] = useState(EMPTY);
  const [note, setNote] = useState<keyof typeof NOTES>('asking');

  // The browser asks the person first.
  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const latitude = coords.latitude.toFixed(5);
        const longitude = coords.longitude.toFixed(5);
        // The answer can come after the person wrote a place.
        setValues((old) => (old.latitude || old.longitude ? old : { ...old, latitude, longitude }));
        setNote('found');
      },
      () => setNote('missing'),
      { timeout: 10_000 },
    );
  }, []);

  const isReady = FIELDS.every(
    (field) => !('most' in field) || isWithin(values[field.name], field.most),
  );

  return (
    <form
      class="grid grid-cols-2 gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const { title, address, latitude, longitude } = values;

        if (isReady) {
          onSend({
            type: 'location',
            ...(title && { title }),
            ...(address && { address }),
            latitude: Number(latitude),
            longitude: Number(longitude),
          });
        }
      }}
    >
      {FIELDS.map((field) => {
        const value = values[field.name];
        const isWrong = 'most' in field && value !== '' && !isWithin(value, field.most);

        return (
          <label key={field.name} class="grid gap-1 text-note text-muted">
            {field.label}
            <Input
              name={field.name}
              value={value}
              inputMode={'most' in field ? 'decimal' : 'text'}
              aria-invalid={isWrong}
              onInput={({ currentTarget }) =>
                setValues({ ...values, [field.name]: currentTarget.value })
              }
            />
            {isWrong && (
              <span class="text-error">
                From -{field.most} to {field.most}
              </span>
            )}
          </label>
        );
      })}
      <output class="col-span-2 text-note text-muted">{NOTES[note]}</output>
      <Button type="submit" tone="strong" class="col-span-2 justify-center" disabled={!isReady}>
        Send the location
      </Button>
    </form>
  );
}
