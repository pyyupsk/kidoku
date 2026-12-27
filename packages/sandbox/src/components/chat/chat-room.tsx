import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';

import { send, tap } from '#lib/send';
import type { Action } from '#utils/message';
import { nameChat, type State } from '#utils/state';

import { BotFace } from './bot-face';
import { MessageItem } from './message-item';

type Props = {
  state: State;
  input: RefObject<HTMLInputElement | null>;
  onQuickReply: () => void;
};

export function ChatRoom({ state, input, onQuickReply }: Readonly<Props>) {
  const { current, customer } = state;
  const list = useRef<HTMLDivElement>(null);
  const messages = state.messages.filter(({ chat }) => chat === current);
  const last = messages.at(-1);
  const isCustomer = current === customer;
  const isWaiting = isCustomer && last?.from === 'user';
  const quickReplies = last?.quickReply?.items ?? [];

  const scrollDown = () => list.current?.scrollTo({ top: list.current.scrollHeight });
  const handleTap = (action: Action) => void tap(current, action);

  useLayoutEffect(scrollDown, [current, messages.length]);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const field = input.current;
    const text = field?.value ?? '';

    if (!field || !text.trim()) {
      return;
    }

    field.value = '';

    try {
      await send(current, { text });
    } catch {
      field.value ||= text;
    }
  }

  return (
    <section
      class="mx-auto flex min-h-0 w-full flex-1 flex-col bg-sky text-on-chat scheme-light md:max-w-102.5"
      aria-labelledby="room"
    >
      <div class="flex h-13 shrink-0 items-center gap-2.5 px-3.5">
        <BotFace size="size-7.5" isWaiting={isWaiting} />
        <h2 id="room" class="text-base font-semibold">
          {isCustomer ? 'Your bot' : nameChat(state, current)}
        </h2>
        <output class="ms-auto text-xs text-on-sky">{isWaiting && 'Waiting for an answer'}</output>
      </div>
      <div ref={list} class="min-h-0 flex-1 overflow-y-auto" role="log" aria-label="Messages">
        <ol class="flex flex-col gap-2.5 px-3 pt-2 pb-4">
          {last ? (
            <li class="self-center rounded-full bg-pill px-3 py-0.5 text-xs/normal text-theirs">
              Today
            </li>
          ) : (
            <li class="max-w-80 self-center rounded-lg bg-pill px-3 py-2 text-xs/normal wrap-anywhere text-theirs">
              {isCustomer
                ? 'Say something to your bot.'
                : `Your bot wrote nothing here yet. The id of this group is ${current}. Give it to your bot as the group of your staff.`}
            </li>
          )}
          {messages.map((message, index) => (
            <MessageItem
              key={`${current}/${index}`}
              message={message}
              isFirst={messages[index - 1]?.from !== message.from}
              isRead={isCustomer && message.from === 'user'}
              onRender={scrollDown}
              onTap={handleTap}
            />
          ))}
        </ol>
      </div>
      <div class="flex shrink-0 gap-2 overflow-x-auto px-3 pt-1 pb-3 empty:hidden">
        {quickReplies.map(({ action }, index) => (
          <button
            key={index}
            type="button"
            class="min-h-9 shrink-0 rounded-full bg-pill px-4 text-theirs"
            onClick={() => {
              onQuickReply();
              handleTap(action);
            }}
          >
            {action.label}
          </button>
        ))}
      </div>
      <form
        class="flex shrink-0 gap-2 bg-theirs px-3 py-2.5"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <input
          ref={input}
          class="h-10 min-w-0 flex-1 rounded-full bg-field px-4 text-base placeholder:text-muted"
          name="text"
          aria-label="Message"
          placeholder={isCustomer ? 'Write as the customer' : 'Write as the staff'}
          autocomplete="off"
          maxLength={5000}
          enterkeyhint="send"
          required
        />
        <button
          class="grid size-10 place-items-center rounded-full bg-ink text-theirs"
          aria-label="Send"
        >
          <svg
            class="w-4.5 fill-none stroke-current"
            viewBox="0 0 18 18"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M9 15V3M4 8l5-5 5 5" />
          </svg>
        </button>
      </form>
    </section>
  );
}
