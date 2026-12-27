import type { State } from '#utils/state';

import { CallItem } from './call-item';
import { ProblemPicker } from './problem-picker';

export function CallList({ state, isOpen }: Readonly<{ state: State; isOpen: boolean }>) {
  const { calls, problem } = state;

  return (
    <section
      class={`${isOpen ? 'block' : 'hidden lg:block'} min-h-0 flex-1 overflow-y-auto border-line bg-panel p-3.5 lg:w-84 lg:flex-none lg:border-s`}
      aria-labelledby="calls-title"
    >
      <ProblemPicker problem={problem} />
      <h2 id="calls-title" class="mb-2 text-note font-semibold">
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
    </section>
  );
}
