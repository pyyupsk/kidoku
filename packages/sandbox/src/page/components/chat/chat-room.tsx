import { IconArrowUp, IconPlus } from '@tabler/icons-preact';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { BotFace } from '#components/ui/bot-face';
import { useLive } from '#page/hooks/useLive';
import { follow, send, sendImage, tap } from '#page/lib/send';
import { readReasons } from '#page/utils/call-text';
import { cn } from '#page/utils/cn';
import { findFailure, nameChat, type State } from '#page/utils/state';
import type { Action } from '#shared/action';
import { IMAGE_TYPES, type Place, type Sticker } from '#shared/message';

import { AttachPanel, type AttachView } from './attach-panel';
import { MessageItem } from './message-item';

type Props = {
  state: State;
  input: RefObject<HTMLInputElement | null>;
  isHidden: boolean;
  onQuickReply: () => void;
};

export function ChatRoom({ state, input, isHidden, onQuickReply }: Readonly<Props>) {
  const { current, customer } = state;
  const list = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [isAttaching, setIsAttaching] = useState(false);
  const [view, setView] = useState<AttachView>();
  const [problem, setProblem] = useState('');
  const isLive = useLive(state.isReady ? current : undefined);
  const messages = state.messages.filter(({ chat }) => chat === current);
  const last = messages.at(-1);
  const isCustomer = current === customer;
  const failure = findFailure(state);
  const isWaiting = isCustomer && last?.from === 'user';
  const quickReplies = last?.quickReply?.items ?? [];

  const scrollDown = () => list.current?.scrollTo({ top: list.current.scrollHeight });

  useLayoutEffect(scrollDown, [current, messages.length, failure?.id]);

  // The panel, the keyboard of a phone and a problem take room from the messages.
  useEffect(() => {
    const element = list.current;

    if (!element) {
      return undefined;
    }

    const sizes = new ResizeObserver(() => element.scrollTo({ top: element.scrollHeight }));
    sizes.observe(element);

    return () => sizes.disconnect();
  }, []);

  function handleView(next: AttachView) {
    setProblem('');
    setView(next);
    setIsAttaching(true);
  }

  const pickImage = () => picker.current?.click();

  // These open something first, and the person can still go back.
  const openers: Record<string, () => void> = {
    location: () => handleView('location'),
    camera: pickImage,
    cameraRoll: pickImage,
  };

  function handleTap(action: Action) {
    const open = openers[action.type];

    if (open) {
      open();
    } else {
      void tap(current, action);
    }
  }

  function closePanel() {
    setProblem('');
    setIsAttaching(false);
    input.current?.focus();
  }

  async function handleMessage(message: Sticker | Place) {
    const [error] = await send(current, { message });

    if (error) {
      setProblem(error.message);
    } else {
      closePanel();
    }
  }

  async function handleFile(field: HTMLInputElement) {
    const file = field.files?.[0];

    if (!file) {
      return;
    }

    const [error] = await sendImage(current, file);
    field.value = ''; // so the same file can go again

    if (error) {
      setProblem(error.message);
      setIsAttaching(true);
    } else {
      closePanel();
    }
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const field = input.current;
    const text = field?.value ?? '';

    if (!field || !text.trim()) {
      return;
    }

    field.value = '';

    const [error] = await send(current, { text });

    if (error) {
      field.value ||= text;
    }
  }

  return (
    <section
      class={cn(
        isHidden ? 'hidden lg:flex' : 'flex',
        'appear mx-auto min-h-0 w-full flex-1 flex-col overflow-hidden bg-sky text-on-chat scheme-light md:max-w-102.5 lg:w-93 lg:flex-none lg:rounded-2xl',
      )}
      aria-labelledby="room"
    >
      <div class="flex h-13 shrink-0 items-center gap-2.5 px-3.5">
        <BotFace isWaiting={isWaiting} />
        <h2 id="room" class="shrink-0 text-base font-semibold">
          {isCustomer ? 'Your bot' : nameChat(state, current)}
        </h2>
        <output class="ms-auto text-xs text-on-sky">
          {isWaiting && !failure && <span class="appear">Waiting for an answer</span>}
        </output>
        {isCustomer && (
          <button
            type="button"
            class="min-h-9 shrink-0 rounded-full bg-theirs px-3 text-note font-medium lg:min-h-8"
            onClick={() => void follow()}
          >
            Add as friend
          </button>
        )}
      </div>
      <div
        ref={list}
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain -outline-offset-2"
        role="log"
        aria-label="Messages"
      >
        <ol
          key={current}
          class="appear flex flex-col gap-2.5 px-3 pt-2 pb-4"
          data-live={isLive || undefined}
        >
          {last ? (
            <li class="self-center rounded-full bg-pill px-3 py-0.5 text-xs/normal text-theirs">
              Today
            </li>
          ) : (
            <li class="max-w-80 self-center rounded-lg bg-pill px-3 py-2 text-xs/normal wrap-anywhere text-theirs">
              {isCustomer
                ? 'Add your bot as a friend, or say something.'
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
          {failure && (
            <li
              key={failure.id}
              class="arrive max-w-72 self-end rounded-lg bg-theirs px-3 py-2 text-note wrap-anywhere text-error"
            >
              <p class="font-semibold">
                {failure.status
                  ? `LINE answered ${failure.status}. The message did not arrive.`
                  : 'The message did not arrive.'}
              </p>
              {readReasons(failure).map((reason) => (
                <p key={reason}>{reason}</p>
              ))}
            </li>
          )}
        </ol>
      </div>
      <div class="flex shrink-0 gap-2 overflow-x-auto overscroll-x-contain px-3 pt-1 pb-3 empty:hidden">
        {quickReplies.map(({ action }) => (
          <button
            key={JSON.stringify(action)}
            type="button"
            class="min-h-9 shrink-0 rounded-full bg-pill px-4 text-theirs"
            onClick={() => {
              // The others stay until the person sends something.
              if (!openers[action.type]) {
                onQuickReply();
              }

              handleTap(action);
            }}
          >
            {action.label}
          </button>
        ))}
      </div>
      <AttachPanel
        isOpen={isAttaching}
        view={view}
        problem={problem}
        onView={handleView}
        onImage={pickImage}
        onSend={(message) => void handleMessage(message)}
      />
      <input
        ref={picker}
        class="hidden"
        type="file"
        accept={IMAGE_TYPES.join(',')}
        aria-label="Image to send"
        onChange={({ currentTarget }) => void handleFile(currentTarget)}
      />
      <form
        class="flex shrink-0 gap-2 bg-theirs px-3 py-2.5"
        onSubmit={(event) => void handleSubmit(event)}
      >
        <button
          type="button"
          class="grid size-10 shrink-0 place-items-center rounded-full text-on-chat hover:bg-field"
          aria-label="Send more"
          aria-expanded={isAttaching}
          aria-controls="attach"
          onClick={() => {
            setProblem('');
            setIsAttaching(!isAttaching);
          }}
        >
          <IconPlus
            class={cn(
              'transition-transform duration-150 ease-out motion-reduce:transition-none',
              isAttaching && 'rotate-45',
            )}
            size={22}
            aria-hidden="true"
          />
        </button>
        <input
          ref={input}
          class="peer h-10 min-w-0 flex-1 rounded-full bg-field px-4 text-base placeholder:text-muted"
          name="text"
          aria-label="Message"
          placeholder={isCustomer ? 'Write as the customer' : 'Write as the staff'}
          autocomplete="off"
          maxLength={5000}
          enterkeyhint="send"
          spellcheck={false}
        />
        <button
          type="submit"
          class="grid size-10 place-items-center rounded-full bg-ink text-theirs peer-placeholder-shown:bg-muted"
          aria-label="Send"
        >
          <IconArrowUp size={20} stroke={2.2} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
