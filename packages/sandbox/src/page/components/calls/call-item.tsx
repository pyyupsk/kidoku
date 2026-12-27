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

type Kind = { Icon: typeof IconApi; name: (who: string) => string; about?: string };

const kinds: Record<Call['kind'], Kind> = {
  text: { Icon: IconMessage, name: () => 'Webhook', about: 'message' },
  tap: { Icon: IconClick, name: () => 'Webhook', about: 'postback' },
  reply: { Icon: IconArrowBackUp, name: () => 'Reply' },
  push: { Icon: IconSend, name: (who: string) => `Push to ${who}` },
  name: { Icon: IconUser, name: () => 'Read a name' },
  check: { Icon: IconListCheck, name: () => 'Check a message' },
  loading: { Icon: IconDots, name: () => 'Show loading' },
  other: { Icon: IconApi, name: () => 'Another call' },
};

const clock = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium' });

function Data({ title, value }: Readonly<{ title: string; value: unknown }>) {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);

  return text ? (
    <>
      <h4 class="mt-2 text-xs text-muted">{title}</h4>
      <pre class="max-h-80 overflow-auto rounded-md bg-soft p-2.5 font-mono text-xs">{text}</pre>
    </>
  ) : null;
}

export function CallItem({ call, state }: Readonly<{ call: Call; state: State }>) {
  const { kind, chat, path, time, status, request, response } = call;
  const { Icon, name, about } = kinds[kind];
  const failed = isFailed(call);

  return (
    <li>
      <details class="group">
        <summary class="-mx-2 flex min-h-9 cursor-pointer list-none items-center gap-2.5 rounded-md px-2 text-note hover:bg-soft lg:min-h-8">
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
          <span class={`tabular-nums ${failed ? 'font-semibold text-error' : 'text-good'}`}>
            {status ?? 'No answer'}
          </span>
          <IconChevronRight
            class="shrink-0 text-muted transition-transform duration-150 ease-out group-open:rotate-90 motion-reduce:transition-none"
            size={16}
            aria-hidden="true"
          />
        </summary>
        <div class="ps-6.5 pt-1 pb-3">
          <p class="font-mono text-xs wrap-anywhere text-muted">{path}</p>
          <Data title="Sent" value={request} />
          <Data title="Answered" value={response} />
        </div>
      </details>
      {failed &&
        readReasons(call).map((reason) => (
          <p key={reason} class="ps-6.5 pb-2 text-note wrap-anywhere text-error">
            {reason}
          </p>
        ))}
    </li>
  );
}
