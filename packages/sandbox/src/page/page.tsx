import { render } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

import { CallList } from '#components/calls/call-list';
import { CardsPage } from '#components/cards/cards-page';
import { ChatRoom } from '#components/chat/chat-room';
import { Sidebar } from '#components/sidebar/sidebar';
import { useChats } from '#page/hooks/useChats';
import { useDrafts } from '#page/hooks/useDrafts';
import { useLive } from '#page/hooks/useLive';
import { useRoute } from '#page/hooks/useRoute';
import { listChats } from '#page/utils/state';

function App() {
  const { state, change, status } = useChats();
  const { route, go } = useRoute();
  const isCardsOpen = route.page === 'cards';
  const isListOpen = route.page === 'calls';
  const wanted = (!isCardsOpen && route.name) || state.customer;
  const isListed = listChats(state).includes(wanted);
  const drafts = useDrafts((card) => change({ name: 'card', data: card }));
  const isReady = useLive(state.isReady ? 'page' : undefined);
  const input = useRef<HTMLInputElement>(null);

  // The customer has a new id after each start, so the address does not keep it.
  const nameRoute = (chat: string) => (chat === state.customer ? '' : chat);

  // The server sends the chats after the page opens, and again with a new customer after a restart.
  useLayoutEffect(() => {
    if (isListed && !isCardsOpen) {
      change({ name: 'open', data: wanted });
    }
  }, [wanted, isListed, isCardsOpen, state.customer]);

  // Everything shows at once, so nothing moves while the earlier messages come.
  if (!state.isReady && status !== 'lost') {
    return null;
  }

  return (
    <>
      <Sidebar
        state={state}
        status={status}
        isListOpen={isListOpen}
        isCardsOpen={isCardsOpen}
        onView={(isOpen) => go(isOpen ? 'calls' : 'chat', nameRoute(state.current))}
        onCards={() => go('cards')}
        onOpen={(chat) => {
          go('chat', nameRoute(chat));
          // The list can hide the input until the next frame.
          requestAnimationFrame(() => input.current?.focus());
        }}
      />
      <main
        class="flex min-h-0 min-w-0 flex-1 lg:gap-3 lg:py-3 lg:pe-3"
        data-ready={isReady || undefined}
      >
        {isCardsOpen ? (
          <CardsPage
            cards={state.cards}
            opened={route.name}
            drafts={drafts}
            onOpen={(name) => go('cards', name)}
          />
        ) : (
          <CallList state={state} isOpen={isListOpen} />
        )}
        {state.customer && !isCardsOpen && (
          <ChatRoom
            state={state}
            input={input}
            isHidden={isListOpen}
            onQuickReply={() => {
              change({ name: 'hideQuickReply' });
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
