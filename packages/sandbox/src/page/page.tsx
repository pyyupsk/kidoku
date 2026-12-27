import { render } from 'preact';
import { useRef } from 'preact/hooks';

import { ChatRoom } from '#components/chat/chat-room';
import { PeopleList } from '#components/people/people-list';
import { useChats } from '#hooks/useChats';

function App() {
  const { state, change, status } = useChats();
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <header class="flex h-13 shrink-0 items-center justify-between gap-4 border-b border-line bg-panel px-4">
        <h1>
          <svg class="h-6.5 w-24.5" role="img" aria-label="kidoku sandbox">
            <use href="#wordmark" />
          </svg>
        </h1>
        <output class="text-note text-muted">{status}</output>
      </header>
      <main class="flex min-h-0 flex-1 flex-col md:flex-row">
        <PeopleList
          state={state}
          onOpen={(chat) => {
            change({ type: 'open', chat });
            input.current?.focus();
          }}
        />
        {state.customer && (
          <ChatRoom
            state={state}
            input={input}
            onQuickReply={() => {
              change({ type: 'hideQuickReply' });
              input.current?.focus();
            }}
          />
        )}
      </main>
    </>
  );
}

const root = document.querySelector('#app');

if (root) {
  render(<App />, root);
}
