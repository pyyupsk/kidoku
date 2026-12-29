import type { ComponentProps } from 'preact';

import { cn } from '#page/utils/cn';

const TONES = {
  soft: 'bg-soft disabled:text-muted',
  strong: 'bg-ink font-semibold text-panel disabled:bg-soft disabled:text-muted',
  quiet: 'text-muted hover:text-ink',
};

const SHAPES = {
  text: 'inline-flex min-h-11 items-center gap-1.5 px-3 text-note lg:min-h-8',
  icon: 'grid size-11 place-items-center lg:size-8',
};

type Props = Omit<ComponentProps<'button'>, 'class'> & {
  tone?: keyof typeof TONES;
  shape?: keyof typeof SHAPES;
  // For layout only. A new look is a new tone or shape.
  class?: string;
};

export function Button({
  tone = 'soft',
  shape = 'text',
  type = 'button',
  class: layout,
  ...props
}: Readonly<Props>) {
  return (
    <button {...props} type={type} class={cn('rounded-lg', TONES[tone], SHAPES[shape], layout)} />
  );
}
