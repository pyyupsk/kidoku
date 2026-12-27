import { IconActivity } from '@tabler/icons-preact';
import { render } from 'preact';
import { useRef, useState } from 'preact/hooks';

import { CallList } from '#components/calls/call-list';
import { ChatRoom } from '#components/chat/chat-room';
import { PeopleList } from '#components/people/people-list';
import { useChats } from '#page/hooks/useChats';
import { PROBLEMS } from '#shared/problem';

function App() {
  const { state, change, status } = useChats();
  const [isListOpen, setIsListOpen] = useState(false);
  const isTrouble = status === 'Connected' && state.problem !== 'none';
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <header class="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-line bg-panel px-4">
        <h1>
          <svg class="h-6.5 w-24.5" role="img" aria-label="kidoku sandbox">
            <use href="#wordmark" />
          </svg>
        </h1>
        <output
          class={`ms-auto text-note ${isTrouble ? 'font-semibold text-error' : 'text-muted'}`}
        >
          {isTrouble ? PROBLEMS[state.problem].name : status}
        </output>
        <button
          type="button"
          class="flex min-h-10 items-center gap-1.5 rounded-md px-2 aria-pressed:bg-soft lg:hidden"
          aria-pressed={isListOpen}
          onClick={() => setIsListOpen(!isListOpen)}
        >
          <IconActivity size={18} aria-hidden="true" />
          What happened
        </button>
      </header>
      <main class="flex min-h-0 flex-1 flex-col md:flex-row">
        <PeopleList
          state={state}
          onOpen={(chat) => {
            change({ type: 'open', chat });
            setIsListOpen(false);
            // The list can hide the input until the next frame.
            requestAnimationFrame(() => input.current?.focus());
          }}
        />
        {state.customer && (
          <ChatRoom
            state={state}
            input={input}
            isHidden={isListOpen}
            onQuickReply={() => {
              change({ type: 'hideQuickReply' });
              input.current?.focus();
            }}
          />
        )}
        <CallList state={state} isOpen={isListOpen} />
      </main>
    </>
  );
}

const root = document.querySelector('#app');

if (root) {
  render(<App />, root);
}
