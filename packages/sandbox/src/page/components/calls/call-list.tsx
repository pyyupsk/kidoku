import { useState } from 'preact/hooks';

import { Segments } from '#components/ui/segments';
import { useLive } from '#page/hooks/useLive';
import { cn } from '#page/utils/cn';
import type { State } from '#page/utils/state';
import { groupCalls, isUnresolved } from '#page/utils/turns';

import { TurnItem } from './turn-item';

export function CallList({ state, isOpen }: Readonly<{ state: State; isOpen: boolean }>) {
  const [isFailedOnly, setIsFailedOnly] = useState(false);
  const isLive = useLive(state.isReady ? `${isFailedOnly}` : undefined);
  const turns = groupCalls(state.calls);
  const failed = turns.filter(isUnresolved);
  const shown = isFailedOnly ? failed : turns;
  const filters = [
    { name: 'All', value: false },
    { name: failed.length > 0 ? `Failed ${failed.length}` : 'Failed', value: true },
  ];

  // Safari keeps no room for our own scrollbar with `scrollbar-gutter`, so it is always there.
  return (
    <section
      class={cn(
        isOpen ? 'block' : 'hidden lg:block',
        'appear min-w-0 flex-1 overflow-y-auto overscroll-contain bg-panel px-4 pb-4 -outline-offset-2 lg:overflow-y-scroll lg:rounded-2xl lg:px-7',
      )}
      aria-labelledby="calls-title"
    >
      <div class="mx-auto max-w-4xl">
        <div class="sticky top-0 z-1 flex items-center justify-between bg-panel py-3">
          <h2 id="calls-title" class="text-base font-semibold">
            What happened
          </h2>
          <Segments options={filters} value={isFailedOnly} onChange={setIsFailedOnly} />
        </div>
        {shown.length === 0 && (
          <p class="text-note text-muted">
            {isFailedOnly
              ? 'No failed message waits for an answer.'
              : 'Each message to your bot shows here, with the calls that your bot makes for it. Select a call to read its data.'}
          </p>
        )}
        <ol data-live={isLive || undefined}>
          {shown
            .map((turn) => <TurnItem key={turn[0].id} turn={turn} state={state} />)
            .toReversed()}
        </ol>
      </div>
    </section>
  );
}
