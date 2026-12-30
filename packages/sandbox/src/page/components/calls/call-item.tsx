import {
  IconApi,
  IconArrowBackUp,
  IconChevronRight,
  IconClick,
  IconDots,
  IconListCheck,
  IconMessage,
  IconPhoto,
  IconSend,
  IconUser,
  IconUserPlus,
} from '@tabler/icons-preact';
import { useState } from 'preact/hooks';

import { readPreview, readReasons } from '#page/utils/call-text';
import { cn } from '#page/utils/cn';
import { nameChat, type State } from '#page/utils/state';
import { type Call, isFailed } from '#shared/call';

import { CallData } from './call-data';

type Kind = { Icon: typeof IconApi; name: (who: string) => string; about?: string };

const kinds: Record<Call['kind'], Kind> = {
  text: { Icon: IconMessage, name: () => 'Webhook', about: 'message' },
  tap: { Icon: IconClick, name: () => 'Webhook', about: 'postback' },
  follow: { Icon: IconUserPlus, name: () => 'Webhook', about: 'follow' },
  reply: { Icon: IconArrowBackUp, name: () => 'Reply' },
  push: { Icon: IconSend, name: (who: string) => `Push to ${who}` },
  name: { Icon: IconUser, name: () => 'Read a name' },
  content: { Icon: IconPhoto, name: () => 'Read a file' },
  check: { Icon: IconListCheck, name: () => 'Check a message' },
  loading: { Icon: IconDots, name: () => 'Show loading' },
  other: { Icon: IconApi, name: () => 'Another call' },
};

const clock = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium' });

export function CallItem({ call, state }: Readonly<{ call: Call; state: State }>) {
  const { kind, chat, time, status } = call;
  const { Icon, name, about } = kinds[kind];
  const failed = isFailed(call);
  // The data stays after the first look, so it can also close with a move.
  const [isRead, setIsRead] = useState(false);
  const reasons = failed ? readReasons(call) : [];

  return (
    <li class="arrive">
      <details class="group" onToggle={() => setIsRead(true)}>
        <summary class="-mx-2 cursor-pointer list-none rounded-md px-2 text-note marker:hidden hover:bg-soft">
          <span class="flex min-h-9 items-center gap-2.5 lg:min-h-8">
            <Icon class="shrink-0 text-muted" size={16} aria-hidden="true" />
            <span class="max-w-1/2 shrink-0 truncate font-medium">
              {name(chat ? nameChat(state, chat) : 'an unknown chat')}
            </span>
            <span class="min-w-0 flex-1 truncate text-muted">{about ?? readPreview(call)}</span>
            <time
              class="text-muted tabular-nums max-sm:hidden"
              dateTime={new Date(time).toISOString()}
            >
              {clock.format(time)}
            </time>
            <span class={cn('tabular-nums', failed ? 'font-semibold text-error' : 'text-good')}>
              {status ?? 'No answer'}
            </span>
            <IconChevronRight
              class="shrink-0 text-muted transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
              size={16}
              aria-hidden="true"
            />
          </span>
          {reasons.map((reason) => (
            <span key={reason} class="block ps-6.5 pb-2 wrap-anywhere text-error">
              {reason}
            </span>
          ))}
        </summary>
        {isRead && <CallData call={call} />}
      </details>
    </li>
  );
}
