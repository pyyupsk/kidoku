import { IconChevronDown } from '@tabler/icons-preact';
import type { ComponentProps } from 'preact';

import { cn } from '#page/utils/cn';

const BOX =
  'w-full min-w-0 rounded-lg border border-muted bg-panel px-2.5 text-base text-ink placeholder:text-muted disabled:border-line disabled:text-muted lg:text-note';

const HEIGHTS = { normal: 'h-11 lg:h-9', small: 'h-11 lg:h-8' };

type InputProps = Omit<ComponentProps<'input'>, 'class' | 'role' | 'size' | 'type'> & {
  size?: keyof typeof HEIGHTS;
};

export function Input({ size = 'normal', ...props }: Readonly<InputProps>) {
  return (
    <input
      autocomplete="off"
      spellcheck={false}
      {...props}
      class={cn(BOX, HEIGHTS[size], 'user-invalid:border-error')}
    />
  );
}

export function Textarea(props: Readonly<Omit<ComponentProps<'textarea'>, 'class'>>) {
  return <textarea {...props} class={cn(BOX, 'field-sizing-content min-h-16 resize-none py-2')} />;
}

export function Select(props: Readonly<Omit<ComponentProps<'select'>, 'class' | 'role'>>) {
  return (
    <span class="relative grid">
      <select {...props} class={cn(BOX, HEIGHTS.normal, 'pe-9')} />
      <IconChevronDown
        class="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-muted"
        size={16}
        aria-hidden="true"
      />
    </span>
  );
}
