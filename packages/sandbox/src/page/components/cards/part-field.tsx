import { IconCheck, IconChevronDown } from '@tabler/icons-preact';

import type { Field } from '#page/parts';

import { ColorField } from './color-field';

type Props = {
  field: Field;
  value: unknown;
  isLocked: boolean;
  onChange: (value?: string | boolean) => void;
};

const box =
  'w-full min-w-0 rounded-lg border border-muted bg-panel px-2.5 text-base disabled:border-line disabled:text-muted lg:text-note';

export function PartField({ field, value, isLocked, onChange }: Readonly<Props>) {
  const { label, kind, options, isNeeded } = field;
  const text = typeof value === 'string' || typeof value === 'number' ? `${value}` : '';
  const change = (next: string) => onChange(next || isNeeded ? next : undefined);
  const hint = isLocked ? ' (made by code)' : '';

  if (kind === 'switch') {
    return (
      <label class="flex min-h-11 items-center gap-2.5 text-note select-none has-enabled:cursor-pointer lg:min-h-9">
        <span class="relative grid">
          <input
            type="checkbox"
            class="peer size-4 appearance-none rounded-sm border border-muted checked:border-ink checked:bg-ink disabled:border-line disabled:checked:bg-muted"
            checked={value === true}
            disabled={isLocked}
            onChange={({ currentTarget }) => onChange(currentTarget.checked || undefined)}
          />
          <IconCheck
            class="pointer-events-none absolute inset-0 m-auto hidden text-panel peer-checked:block"
            size={12}
            stroke={3}
            aria-hidden="true"
          />
        </span>
        {label}
        {hint}
      </label>
    );
  }

  if (kind === 'color') {
    return (
      <ColorField
        label={`${label}${hint}`}
        value={text}
        isLocked={isLocked}
        boxClass={box}
        onChange={change}
      />
    );
  }

  return (
    <label class="grid gap-1 text-note">
      <span class="text-muted">
        {label}
        {hint}
      </span>
      {options && (
        <span class="relative grid">
          <select
            class={`${box} h-11 pe-9 lg:h-9`}
            value={text}
            disabled={isLocked}
            onChange={({ currentTarget }) => change(currentTarget.value)}
          >
            {!isNeeded && <option value="">Default</option>}
            {[...new Set([...options, ...(text ? [text] : [])])].map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <IconChevronDown
            class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted"
            size={16}
            aria-hidden="true"
          />
        </span>
      )}
      {!options && kind === 'long' && (
        <textarea
          class={`${box} field-sizing-content min-h-16 resize-none py-2`}
          value={text}
          disabled={isLocked}
          onInput={({ currentTarget }) => change(currentTarget.value)}
        />
      )}
      {!options && !kind && (
        <input
          class={`${box} h-11 lg:h-9`}
          value={text}
          disabled={isLocked}
          autocomplete="off"
          spellcheck={false}
          onInput={({ currentTarget }) => change(currentTarget.value)}
        />
      )}
    </label>
  );
}
