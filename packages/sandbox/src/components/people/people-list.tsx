import { listChats, nameChat, type State } from '#utils/state';

type Props = { state: State; onOpen: (chat: string) => void };

export function PeopleList({ state, onOpen }: Readonly<Props>) {
  return (
    <nav
      class="shrink-0 border-line bg-panel px-3 py-1.5 md:w-58 md:border-e md:p-3.5"
      aria-labelledby="people-title"
    >
      <h2 id="people-title" class="sr-only text-note font-semibold md:not-sr-only md:mb-2">
        People
      </h2>
      <ul class="flex gap-1 overflow-x-auto md:block">
        {listChats(state).map((chat) => {
          const count = state.unread[chat];

          return (
            <li key={chat} class="shrink-0">
              <button
                type="button"
                class="flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-2 py-1 hover:bg-soft aria-[current]:bg-soft aria-[current]:font-semibold"
                aria-current={chat === state.current ? 'true' : undefined}
                onClick={() => onOpen(chat)}
              >
                {nameChat(state, chat)}
                {count ? <small class="text-xs font-semibold">{`${count} new`}</small> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
