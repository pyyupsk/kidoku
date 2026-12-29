import { render } from 'preact';
import { useRef, useState } from 'preact/hooks';

import { CallList } from '#components/calls/call-list';
import { CardList } from '#components/cards/card-list';
import { ChatRoom } from '#components/chat/chat-room';
import { Sidebar } from '#components/sidebar/sidebar';
import { useChats } from '#page/hooks/useChats';

function App() {
  const { state, change, status } = useChats();
  const [isListOpen, setIsListOpen] = useState(false);
  const [isCardsOpen, setIsCardsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <Sidebar
        state={state}
        status={status}
        isListOpen={isListOpen}
        isCardsOpen={isCardsOpen}
        onView={setIsListOpen}
        onCards={() => setIsCardsOpen(true)}
        onOpen={(chat) => {
          change({ type: 'open', chat });
          setIsListOpen(false);
          setIsCardsOpen(false);
          // The list can hide the input until the next frame.
          requestAnimationFrame(() => input.current?.focus());
        }}
      />
      <main class="flex min-h-0 min-w-0 flex-1 lg:gap-3 lg:py-3 lg:pe-3">
        {isCardsOpen ? (
          <CardList cards={state.cards} />
        ) : (
          <CallList state={state} isOpen={isListOpen} />
        )}
        {state.customer && !isCardsOpen && (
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
      </main>
    </>
  );
}

const root = document.querySelector('#app');

if (root) {
  render(<App />, root);
}
