import { IconLayoutCards, IconMenu2 } from '@tabler/icons-preact';
import { useRef } from 'preact/hooks';

import { Segments } from '#components/ui/segments';
import type { Status } from '#page/hooks/useChats';
import { cn } from '#page/utils/cn';
import type { State } from '#page/utils/state';
import { PROBLEMS } from '#shared/problem';

import { NavItem } from './nav-item';
import { PeopleList } from './people-list';
import { ProblemPicker } from './problem-picker';

type Props = {
  state: State;
  status: Status;
  isListOpen: boolean;
  isCardsOpen: boolean;
  onOpen: (chat: string) => void;
  onView: (isListOpen: boolean) => void;
  onCards: () => void;
};

const STATUSES = {
  connecting: 'Connecting',
  connected: 'Connected',
  lost: 'Not connected. Is `cf dev` running?',
};

const views = [
  { name: 'Chat', value: false },
  { name: 'What happened', value: true },
];

// A narrow screen has room for a bar only, so the choices open over the page.
export function Sidebar({ state, status, ...props }: Readonly<Props>) {
  const { isListOpen, isCardsOpen, onOpen, onView, onCards } = props;
  const menu = useRef<HTMLDivElement>(null);
  const isConnected = status === 'connected';
  const isTrouble = isConnected && state.problem !== 'none';
  const hasNew = Object.values(state.unread).some((count) => count > 0);

  return (
    <header class="flex shrink-0 flex-wrap items-center gap-x-2 border-b border-line bg-panel px-3 lg:w-53 lg:flex-col lg:flex-nowrap lg:items-stretch lg:border-0 lg:bg-transparent lg:pt-5 lg:pb-4">
      <button
        type="button"
        class="relative -ms-2 grid size-11 place-items-center lg:hidden"
        popovertarget="menu"
        aria-label={hasNew ? 'Menu, new messages' : 'Menu'}
      >
        <IconMenu2 size={20} aria-hidden="true" />
        {hasNew && <span class="absolute end-2.5 top-2.5 size-2 rounded-full bg-focus" />}
      </button>
      <h1 class="me-auto lg:mb-6 lg:px-2">
        <svg class="h-5.25 w-20" role="img" aria-label="kidoku sandbox">
          <use href="#wordmark" />
        </svg>
      </h1>
      {!isCardsOpen && (
        <div class="my-2 lg:hidden">
          <Segments options={views} value={isListOpen} onChange={onView} />
        </div>
      )}
      <div
        ref={menu}
        id="menu"
        popover="auto"
        class="inset-y-0 h-dvh w-72 flex-col gap-6 overflow-y-auto overscroll-contain bg-panel px-3 py-5 text-ink transition transition-discrete duration-200 ease-out backdrop:bg-black/50 backdrop:opacity-0 backdrop:transition backdrop:transition-discrete backdrop:duration-200 open:flex open:backdrop:opacity-100 motion-reduce:transition-none motion-reduce:backdrop:transition-none max-lg:-translate-x-full max-lg:open:translate-x-0 lg:static lg:flex lg:h-auto lg:w-auto lg:bg-transparent lg:p-0 starting:open:backdrop:opacity-0 max-lg:starting:open:-translate-x-full"
      >
        <nav class="grid gap-6" aria-label="Pages">
          <PeopleList
            state={state}
            isShown={!isCardsOpen}
            onOpen={(chat) => {
              menu.current?.hidePopover();
              onOpen(chat);
            }}
          />
          <NavItem
            icon={IconLayoutCards}
            isCurrent={isCardsOpen}
            onClick={() => {
              menu.current?.hidePopover();
              onCards();
            }}
          >
            Cards
          </NavItem>
        </nav>
        <ProblemPicker problem={state.problem} />
      </div>
      <output
        class={cn(
          'basis-full pb-2 text-xs lg:mt-auto lg:basis-auto lg:px-2 lg:pt-4 lg:pb-0',
          isTrouble || !isConnected ? 'font-semibold text-error' : 'text-muted max-lg:sr-only',
        )}
      >
        {isTrouble ? PROBLEMS[state.problem].name : STATUSES[status]}
      </output>
    </header>
  );
}
