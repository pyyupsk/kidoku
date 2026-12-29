import type { PropsWithChildren } from 'preact/compat';

import { cn } from '#page/utils/cn';

// Opens and closes a part of the page. Nobody can reach what is in a closed one.
export function Reveal({ isOpen, children }: Readonly<PropsWithChildren<{ isOpen: boolean }>>) {
  return (
    <div
      class={cn(
        'overflow-clip transition-all ease-out motion-reduce:transition-opacity',
        isOpen ? 'h-auto duration-200' : 'invisible h-0 opacity-0 duration-130',
      )}
    >
      {children}
    </div>
  );
}
