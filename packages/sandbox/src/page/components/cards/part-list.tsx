import { useEffect, useRef } from 'preact/hooks';

import { listRows } from '#page/parts';
import type { CardMessage } from '#shared/card';

type Props = { message: CardMessage; path: string; onPick: (path: string) => void };

// Tailwind needs whole class names. LINE takes deeper boxes, and they stay at the last step.
const INDENTS = ['ps-2', 'ps-5', 'ps-8', 'ps-11', 'ps-14'];

export function PartList({ message, path, onPick }: Readonly<Props>) {
  const list = useRef<HTMLUListElement>(null);

  // The focus follows the arrow keys.
  useEffect(() => {
    if (list.current?.contains(document.activeElement)) {
      list.current.querySelector<HTMLElement>('[aria-current]')?.focus();
    }
  }, [path]);

  return (
    <section class="lg:order-first lg:w-48 lg:shrink-0 lg:overflow-y-auto" aria-labelledby="parts">
      <h3 id="parts" class="px-2 pb-1.5 text-xs font-medium text-muted">
        Parts
      </h3>
      <ul ref={list} class="grid gap-0.5">
        {listRows(message).map((row) => (
          <li key={row.path} class="min-w-0">
            <button
              type="button"
              class={`${INDENTS[row.depth] ?? 'ps-14'} flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg pe-2 text-start text-note hover:bg-soft aria-[current]:bg-soft aria-[current]:font-semibold lg:min-h-8`}
              aria-current={row.path === path ? 'true' : undefined}
              onClick={() => onPick(row.path)}
            >
              {row.title}
              <span class="truncate font-normal text-muted">{row.text}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
