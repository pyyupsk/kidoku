import {
  IconApi,
  IconArrowBackUp,
  IconChevronRight,
  IconClick,
  IconDots,
  IconListCheck,
  IconMessage,
  IconSend,
  IconUser,
} from '@tabler/icons-preact';

import { nameChat, type State } from '#page/state';
import { type Call, isFailed, readPreview, readReasons } from '#shared/call';

const kinds = {
  text: { Icon: IconMessage, name: (who: string) => `Text from ${who}` },
  tap: { Icon: IconClick, name: (who: string) => `Tap from ${who}` },
  reply: { Icon: IconArrowBackUp, name: (who: string) => `Reply to ${who}` },
  push: { Icon: IconSend, name: (who: string) => `Push to ${who}` },
  name: { Icon: IconUser, name: (who: string) => `Read a name in ${who}` },
  check: { Icon: IconListCheck, name: () => 'Check a message' },
  loading: { Icon: IconDots, name: (who: string) => `Show loading to ${who}` },
  other: { Icon: IconApi, name: () => 'Another call' },
};

const clock = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium' });

function Data({ title, value }: Readonly<{ title: string; value: unknown }>) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);

  return text ? (
    <>
      <h3 class="mt-2 text-xs text-muted">{title}</h3>
      <pre class="max-h-80 overflow-auto rounded-md bg-soft p-2.5 font-mono text-xs">{text}</pre>
    </>
  ) : null;
}

export function CallItem({ call, state }: Readonly<{ call: Call; state: State }>) {
  const { kind, chat, path, time, status, request, response } = call;
  const { Icon, name } = kinds[kind];
  const failed = isFailed(call);

  return (
    <li class="border-b border-line">
      <details class="group">
        <summary class="-mx-2 cursor-pointer list-none rounded-md p-2 text-note hover:bg-soft">
          <span class="flex items-center gap-2">
            <Icon class="shrink-0 text-muted" size={16} aria-hidden="true" />
            <span class="min-w-0 flex-1 wrap-anywhere">
              {name(chat ? nameChat(state, chat) : 'an unknown chat')}
            </span>
            <span class={`tabular-nums ${failed ? 'font-semibold text-error' : 'text-good'}`}>
              {status ?? 'No answer'}
            </span>
            <IconChevronRight
              class="shrink-0 text-muted transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
              size={16}
              aria-hidden="true"
            />
          </span>
          <span class="flex gap-2 ps-6 text-xs text-muted">
            <span class="min-w-0 flex-1 truncate">{readPreview(call)}</span>
            <time class="tabular-nums" dateTime={new Date(time).toISOString()}>
              {clock.format(time)}
            </time>
          </span>
        </summary>
        <div class="ps-6 pt-1 pb-3">
          <p class="font-mono text-xs wrap-anywhere text-muted">{path}</p>
          <Data title="Sent" value={request} />
          <Data title="Answered" value={response} />
        </div>
      </details>
      {failed &&
        readReasons(call).map((reason) => (
          <p key={reason} class="ps-6 pb-2 text-note wrap-anywhere text-error">
            {reason}
          </p>
        ))}
    </li>
  );
}
