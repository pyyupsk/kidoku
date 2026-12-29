import { useState } from 'preact/hooks';

import { type Hsl, printHex, readHsl } from '#page/utils/color';

type Props = { value: string; onChange: (value: string) => void };

const HUES = [0, 60, 120, 180, 240, 300, 360].map((hue) => `hsl(${hue} 100% 50%)`);

const SLIDERS = [
  { key: 'hue', label: 'Hue', max: 360 },
  { key: 'saturation', label: 'Saturation', max: 100 },
  { key: 'lightness', label: 'Lightness', max: 100 },
] as const;

function listStops(key: keyof Hsl, { hue, saturation, lightness }: Hsl) {
  switch (key) {
    case 'hue':
      return HUES;
    case 'saturation':
      return [`hsl(${hue} 0% ${lightness}%)`, `hsl(${hue} 100% ${lightness}%)`];
    default:
      return [0, 50, 100].map((stop) => `hsl(${hue} ${saturation}% ${stop}%)`);
  }
}

export function ColorSliders({ value, onChange }: Readonly<Props>) {
  const [last, setLast] = useState(() => readHsl(value));
  // A gray has no hue, so the sliders stay where they are until another color comes.
  const color = printHex(last) === value.toUpperCase() ? last : readHsl(value);

  return (
    <div class="grid gap-2 rounded-lg bg-soft p-3">
      {SLIDERS.map(({ key, label, max }) => (
        <label key={key} class="grid gap-1 text-xs text-muted">
          {label}
          <input
            type="range"
            min={0}
            max={max}
            value={color[key]}
            class="bg-(image:--stops)"
            style={{ '--stops': `linear-gradient(to right, ${listStops(key, color).join()})` }}
            onInput={({ currentTarget }) => {
              const next = { ...color, [key]: currentTarget.valueAsNumber };
              setLast(next);
              onChange(printHex(next));
            }}
          />
        </label>
      ))}
    </div>
  );
}
