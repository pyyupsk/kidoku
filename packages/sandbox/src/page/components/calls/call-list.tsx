import type { State } from '#page/state';

import { CallItem } from './call-item';

export function CallList({ state, isOpen }: Readonly<{ state: State; isOpen: boolean }>) {
  const { calls } = state;

  return (
    <section
      class={`${isOpen ? 'block' : 'hidden lg:block'} min-w-0 flex-1 overflow-y-auto bg-panel px-4 py-4 lg:rounded-2xl lg:px-7 lg:py-5`}
      aria-labelledby="calls-title"
    >
      <div class="mx-auto max-w-4xl">
        {' '}
        <h2 id="calls-title" class="mb-2 text-base font-semibold">
          What happened
        </h2>
        {calls.length === 0 && (
          <p class="text-note text-muted">
            Each webhook to your bot and each call to LINE shows here. Select one to read its data.
          </p>
        )}
        <ol>
          {calls.map((call) => <CallItem key={call.id} call={call} state={state} />).toReversed()}
        </ol>
      </div>{' '}
    </section>
  );
}
