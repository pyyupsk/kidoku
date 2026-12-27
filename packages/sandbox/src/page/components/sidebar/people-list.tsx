import { IconUser, IconUsers } from '@tabler/icons-preact';

import { listChats, nameChat, type State } from '#page/state';

type Props = { state: State; onOpen: (chat: string) => void };

export function PeopleList({ state, onOpen }: Readonly<Props>) {
  return (
    <nav aria-labelledby="people-title">
      <h2 id="people-title" class="px-2 pb-1.5 text-xs font-medium text-muted">
        Chats
      </h2>
      <ul class="grid gap-0.5">
        {listChats(state).map((chat) => {
          const count = state.unread[chat];
          const Icon = chat.startsWith('U') ? IconUser : IconUsers;

          return (
            <li key={chat}>
              <button
                type="button"
                class="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 text-start text-muted hover:text-ink aria-[current]:bg-pick aria-[current]:font-semibold aria-[current]:text-ink max-lg:aria-[current]:bg-soft lg:min-h-9"
                aria-current={chat === state.current ? 'true' : undefined}
                onClick={() => onOpen(chat)}
              >
                <Icon class="shrink-0" size={16} stroke={1.75} aria-hidden="true" />
                {nameChat(state, chat)}
                {count ? (
                  <small class="ms-auto text-xs font-semibold text-ink">{`${count} new`}</small>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
