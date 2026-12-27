import { useState } from 'preact/hooks';

import type { State } from '#page/state';
import { groupCalls } from '#page/turns';
import { isFailed } from '#shared/call';

import { TurnItem } from './turn-item';

export function CallList({ state, isOpen }: Readonly<{ state: State; isOpen: boolean }>) {
  const [isFailedOnly, setIsFailedOnly] = useState(false);
  const turns = groupCalls(state.calls);
  const failed = turns.filter((turn) => turn.some(isFailed));
  const shown = isFailedOnly ? failed : turns;
  const filters = [
    { name: 'All', isPicked: !isFailedOnly },
    { name: failed.length > 0 ? `Failed ${failed.length}` : 'Failed', isPicked: isFailedOnly },
  ];

  return (
    <section
      class={`${isOpen ? 'block' : 'hidden lg:block'} min-w-0 flex-1 overflow-y-auto bg-panel px-4 pb-4 lg:rounded-2xl lg:px-7`}
      aria-labelledby="calls-title"
    >
      <div class="mx-auto max-w-4xl">
        <div class="sticky top-0 z-1 flex items-center justify-between bg-panel py-3">
          <h2 id="calls-title" class="text-base font-semibold">
            What happened
          </h2>
          <div class="flex rounded-lg bg-soft p-0.75 text-note">
            {filters.map(({ name, isPicked }, index) => (
              <button
                key={index}
                type="button"
                class="min-h-9 rounded-md px-3 text-muted tabular-nums aria-pressed:bg-pick aria-pressed:font-semibold aria-pressed:text-ink lg:min-h-8"
                aria-pressed={isPicked}
                onClick={() => setIsFailedOnly(index === 1)}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 && (
          <p class="text-note text-muted">
            {isFailedOnly
              ? 'No call failed.'
              : 'Each message to your bot shows here, with the calls that your bot makes for it. Select a call to read its data.'}
          </p>
        )}
        <ol>
          {shown
            .map((turn) => <TurnItem key={turn[0].id} turn={turn} state={state} />)
            .toReversed()}
        </ol>
      </div>
    </section>
  );
}
