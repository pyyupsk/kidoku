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
      <header>
        <h1>
          <svg role="img" aria-label="kidoku sandbox">
            <use href="#wordmark" />
          </svg>
        </h1>
        <output id="status">{status}</output>
      </header>
      <main>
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
