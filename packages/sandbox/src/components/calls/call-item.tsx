import {
  IconApi,
  IconArrowBackUp,
  IconClick,
  IconDots,
  IconListCheck,
  IconMessage,
  IconSend,
  IconUser,
} from '@tabler/icons-preact';

import { type Call, isFailed, readReasons } from '#utils/call';
import { nameChat, type State } from '#utils/state';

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
      <details>
        <summary class="flex min-h-10 cursor-pointer list-none items-center gap-2 py-2 text-note">
          <time class="text-muted tabular-nums" dateTime={new Date(time).toISOString()}>
            {clock.format(time)}
          </time>
          <Icon class="shrink-0 text-muted" size={16} aria-hidden="true" />
          <span class="min-w-0 flex-1 wrap-anywhere">
            {name(chat ? nameChat(state, chat) : 'an unknown chat')}
          </span>
          <span class={failed ? 'font-semibold text-error' : 'text-good'}>
            {status ?? 'No answer'}
          </span>
        </summary>
        <div class="pb-3">
          <p class="font-mono text-xs wrap-anywhere text-muted">{path}</p>
          <Data title="Sent" value={request} />
          <Data title="Answered" value={response} />
        </div>
      </details>
      {failed &&
        readReasons(call).map((reason) => (
          <p key={reason} class="pb-2 text-note wrap-anywhere text-error">
            {reason}
          </p>
        ))}
    </li>
  );
}
