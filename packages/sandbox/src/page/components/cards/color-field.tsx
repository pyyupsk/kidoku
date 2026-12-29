import { IconAdjustmentsHorizontal } from '@tabler/icons-preact';
import { useId, useState } from 'preact/hooks';

import { Input } from '#components/ui/field';
import { Reveal } from '#components/ui/reveal';
import { cn } from '#page/utils/cn';

import { ColorSliders } from './color-sliders';

type Props = {
  label: string;
  value: string;
  isLocked: boolean;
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

export function ColorField({ label, value, isLocked, onChange }: Readonly<Props>) {
  const hint = useId();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div class="group grid gap-2 text-note">
      <label class="grid gap-1">
        <span class="text-muted">{label}</span>
        <Input
          value={value}
          disabled={isLocked}
          placeholder="Default"
          aria-describedby={hint}
          pattern="#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?|\{\{.+\}\}"
          onInput={({ currentTarget }) => onChange(currentTarget.value)}
        />
      </label>
      <p id={hint} class="hidden text-error group-has-user-invalid:block">
        LINE takes a color such as #0B7A3B.
      </p>
      <div>
        <fieldset class="flex min-w-0 flex-wrap gap-1.5" aria-label={`Colors for ${label}`}>
          {Object.entries(COLORS).map(([name, color]) => (
            <button
              key={name}
              type="button"
              class={cn(SWATCH, 'bg-(--swatch)')}
              style={{ '--swatch': color }}
              aria-label={name}
              aria-pressed={value.toUpperCase() === color}
              disabled={isLocked}
              onClick={() => onChange(value.toUpperCase() === color ? '' : color)}
            />
          ))}
          <button
            type="button"
            class={cn(SWATCH, 'grid place-items-center text-muted hover:text-ink')}
            aria-label={`Another color for ${label}`}
            aria-expanded={isOpen}
            disabled={isLocked}
            onClick={() => setIsOpen(!isOpen)}
          >
            <IconAdjustmentsHorizontal size={14} aria-hidden="true" />
          </button>
        </fieldset>
        <Reveal isOpen={isOpen && !isLocked}>
          <div class="pt-2">
            <ColorSliders value={value} onChange={onChange} />
          </div>
        </Reveal>
      </div>
    </div>
  );
}
