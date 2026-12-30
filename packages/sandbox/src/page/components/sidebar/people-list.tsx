import { IconUser, IconUsers } from '@tabler/icons-preact';

import { listChats, nameChat, type State } from '#page/utils/state';
import { isPerson } from '#shared/event';

import { NavItem } from './nav-item';

type Props = { state: State; isShown: boolean; onOpen: (chat: string) => void };

export function PeopleList({ state, isShown, onOpen }: Readonly<Props>) {
  return (
    <section aria-labelledby="people-title">
      <h2 id="people-title" class="px-2 pb-1.5 text-xs font-medium text-muted">
        Chats
      </h2>
      <ul class="grid gap-0.5">
        {listChats(state).map((chat) => {
          const count = state.unread[chat];

          return (
            <li key={chat}>
              <NavItem
                icon={isPerson(chat) ? IconUser : IconUsers}
                isCurrent={isShown && chat === state.current}
                onClick={() => onOpen(chat)}
              >
                {nameChat(state, chat)}
                {count ? (
                  <small class="ms-auto text-xs font-semibold text-ink">{`${count} new`}</small>
                ) : null}
              </NavItem>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
