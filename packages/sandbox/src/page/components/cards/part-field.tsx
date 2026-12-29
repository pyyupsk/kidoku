import { IconCheck } from '@tabler/icons-preact';

import { Input, Select, Textarea } from '#components/ui/field';
import type { Field } from '#page/utils/parts';

import { ColorField } from './color-field';

type Props = {
  field: Field;
  value: unknown;
  isLocked: boolean;
  onChange: (value?: string | boolean) => void;
};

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
            class="peer size-4 appearance-none rounded-sm border border-muted transition-colors duration-120 ease-out checked:border-ink checked:bg-ink disabled:border-line disabled:checked:bg-muted"
            checked={value === true}
            disabled={isLocked}
            onChange={({ currentTarget }) => onChange(currentTarget.checked || undefined)}
          />
          <IconCheck
            class="pointer-events-none absolute inset-0 m-auto scale-50 text-panel opacity-0 transition duration-120 ease-out peer-checked:scale-100 peer-checked:opacity-100 motion-reduce:transition-opacity"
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
      <ColorField label={`${label}${hint}`} value={text} isLocked={isLocked} onChange={change} />
    );
  }

  return (
    <label class="grid gap-1 text-note">
      <span class="text-muted">
        {label}
        {hint}
      </span>
      {options && (
        <Select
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
        </Select>
      )}
      {!options && kind === 'long' && (
        <Textarea
          value={text}
          disabled={isLocked}
          onInput={({ currentTarget }) => change(currentTarget.value)}
        />
      )}
      {!options && !kind && (
        <Input
          value={text}
          disabled={isLocked}
          onInput={({ currentTarget }) => change(currentTarget.value)}
        />
      )}
    </label>
  );
}
