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
    <section class="chat" aria-labelledby="room">
      <div class="room">
        <BotFace isWaiting={isWaiting} />
        <h2 id="room">{isCustomer ? 'Your bot' : nameChat(state, current)}</h2>
        <output id="waiting">{isWaiting && 'Waiting for an answer'}</output>
      </div>
      <div id="messages" ref={list} role="log" aria-label="Messages">
        <ol>
          {last ? (
            <li class="day">Today</li>
          ) : (
            <li class="note">
              {isCustomer
                ? 'Say something to your bot.'
                : `Your bot wrote nothing here yet. The id of this group is ${current}. Give it to your bot as the group of your staff.`}
            </li>
          )}
          {messages.map((message, index) => (
            <MessageItem
              key={`${current}/${index}`}
              message={message}
              isRead={isCustomer && message.from === 'user'}
              onRender={scrollDown}
              onTap={handleTap}
            />
          ))}
        </ol>
      </div>
      <div id="quick">
        {quickReplies.map(({ action }, index) => (
          <button
            key={index}
            type="button"
            onClick={() => {
              onQuickReply();
              handleTap(action);
            }}
          >
            {action.label}
          </button>
        ))}
      </div>
      <form id="composer" onSubmit={(event) => void handleSubmit(event)}>
        <input
          ref={input}
          name="text"
          aria-label="Message"
          placeholder={isCustomer ? 'Write as the customer' : 'Write as the staff'}
          autocomplete="off"
          maxLength={5000}
          enterkeyhint="send"
          required
        />
        <button aria-label="Send">
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path d="M9 15V3M4 8l5-5 5 5" />
          </svg>
        </button>
      </form>
    </section>
  );
}
