import { listChats, nameChat, type State } from '#utils/state';

type Props = { state: State; onOpen: (chat: string) => void };

export function PeopleList({ state, onOpen }: Readonly<Props>) {
  return (
    <nav aria-labelledby="people-title">
      <h2 id="people-title">People</h2>
      <ul id="people">
        {listChats(state).map((chat) => {
          const count = state.unread[chat];

          return (
            <li key={chat}>
              <button
                type="button"
                aria-current={chat === state.current ? 'true' : undefined}
                onClick={() => onOpen(chat)}
              >
                {nameChat(state, chat)}
                {count ? <small>{`${count} new`}</small> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
