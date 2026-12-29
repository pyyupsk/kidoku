import { IconAdjustmentsHorizontal } from '@tabler/icons-preact';
import { useId, useState } from 'preact/hooks';

import { ColorSliders } from './color-sliders';

type Props = {
  label: string;
  value: string;
  isLocked: boolean;
  boxClass: string;
  onChange: (value: string) => void;
};

const COLORS = {
  Black: '#111111',
  Gray: '#666666',
  White: '#FFFFFF',
  Red: '#C62828',
  Orange: '#E65100',
  Green: '#0B7A3B',
  Blue: '#1746A8',
};

const SWATCH =
  'relative size-9 rounded-full border border-muted outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-ink disabled:opacity-40 lg:size-6';

export function ColorField({ label, value, isLocked, boxClass, onChange }: Readonly<Props>) {
  const hint = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div class="group grid gap-2 text-note">
      <label class="grid gap-1">
        <span class="text-muted">{label}</span>
        <input
          class={`${boxClass} h-11 user-invalid:border-error lg:h-9`}
          value={value}
          disabled={isLocked}
          placeholder="Default"
          aria-describedby={hint}
          pattern="#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?|\{\{.+\}\}"
          autocomplete="off"
          spellcheck={false}
          onInput={({ currentTarget }) => onChange(currentTarget.value)}
        />
      </label>
      <p id={hint} class="hidden text-error group-has-user-invalid:block">
        LINE takes a color such as #0B7A3B.
      </p>
      <div class="flex flex-wrap gap-1.5" role="group" aria-label={`Colors for ${label}`}>
        {Object.entries(COLORS).map(([name, color]) => (
          <button
            key={name}
            type="button"
            class={SWATCH}
            style={{ backgroundColor: color }}
            aria-label={name}
            aria-pressed={value.toUpperCase() === color}
            disabled={isLocked}
            onClick={() => onChange(value.toUpperCase() === color ? '' : color)}
          />
        ))}
        <button
          type="button"
          class={`${SWATCH} grid place-items-center text-muted hover:text-ink`}
          aria-label={`Another color for ${label}`}
          aria-expanded={isOpen}
          disabled={isLocked}
          onClick={() => setIsOpen(!isOpen)}
        >
          <IconAdjustmentsHorizontal size={14} aria-hidden="true" />
        </button>
      </div>
      {isOpen && !isLocked && <ColorSliders value={value} onChange={onChange} />}
    </div>
  );
}
