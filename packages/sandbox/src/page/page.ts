import type { FlexMessageElement } from 'line-flex-message-preview/element';

import type { ChatMessage } from '#lib/chats';
import type { Action } from '#utils/message';

type People = { customer: string; group: string };

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);

  if (!(element instanceof type)) {
    throw new TypeError(`The page has no ${selector}.`);
  }

  return element;
}

const list = find('#messages', HTMLOListElement);
const quick = find('#quick', HTMLDivElement);
const people = find('#people', HTMLUListElement);
const room = find('#room', HTMLHeadingElement);
const face = find('#face', SVGUseElement);
const waiting = find('#waiting', HTMLOutputElement);
const status = find('#status', HTMLOutputElement);
const composer = find('#composer', HTMLFormElement);
const input = find('#composer input', HTMLInputElement);
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

let { customer, group }: People = { customer: '', group: '' };
let current = '';
let messages: ChatMessage[] = [];
const unread = new Map<string, number>();

const readCurrent = () => messages.filter(({ chat }) => chat === current);

function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]>,
  ...children: Node[]
) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);

  return element;
}

function createFace() {
  const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  picture.setAttribute('class', 'face');
  picture.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#face-done');
  picture.append(use);

  return picture;
}

const scrollDown = () => list.scrollTo({ top: list.scrollHeight });

async function send(body: { text: string } | { action: Action }) {
  await fetch('/sandbox/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat: current, ...body }),
  });
}

async function tap(action: Action) {
  if (action.type === 'uri') {
    // A bot can send any text here, so only the links that LINE takes open.
    if (/^(https?|tel|mailto|line):/i.test(action.uri ?? '')) {
      create('a', { href: action.uri, target: '_blank', rel: 'noreferrer' }).click();
    }
  } else if (action.type === 'clipboard') {
    await navigator.clipboard.writeText(action.clipboardText ?? '');
  } else {
    await send({ action });
  }
}

function createCard(card: object, text: string): FlexMessageElement {
  const element = create('flex-message', { message: card, ariaLabel: text });
  element.addEventListener('flex-message-render', () => {
    // The renderer makes its buttons for a mouse only.
    for (const button of element.shadowRoot?.querySelectorAll<HTMLElement>('.act') ?? []) {
      button.tabIndex = 0;
      button.role = 'button';
    }

    scrollDown();
  });
  element.addEventListener('keydown', (event) => {
    const [button] = event.composedPath();

    if (event.key === 'Enter' && button instanceof HTMLElement) {
      button.click();
    }
  });
  element.addEventListener('flex-message-action', ({ detail }) => void tap(detail.action));

  return element;
}

function show({ from, text, card, time }: ChatMessage) {
  if (from === 'error') {
    list.append(create('li', { className: from, textContent: text }));

    return;
  }

  const read = from === 'user' && current === customer ? 'Read\n' : '';

  list.append(
    create(
      'li',
      { className: from },
      ...(from === 'bot' ? [createFace()] : []),
      card ? createCard(card, text) : create('p', { textContent: text }),
      create('time', {
        dateTime: new Date(time).toISOString(),
        innerText: read + clock.format(time),
      }),
    ),
  );
}

function showState() {
  const last = readCurrent().at(-1);
  const isWaiting = current === customer && last?.from === 'user';
  waiting.textContent = isWaiting ? 'Waiting for an answer' : '';
  face.setAttribute('href', isWaiting ? '#face-waiting' : '#face-done');

  quick.replaceChildren(
    ...(last?.quickReply?.items ?? []).map(({ action }) =>
      create('button', {
        type: 'button',
        textContent: action.label ?? '',
        onclick() {
          delete last?.quickReply;
          quick.replaceChildren();
          input.focus();
          void tap(action);
        },
      }),
    ),
  );
  scrollDown();
}

function listChats() {
  const others = new Set(messages.map(({ chat }) => chat));
  others.delete(customer);

  return others.size > 0 ? [...others] : [group];
}

function showPeople() {
  const others = listChats();

  const nameChat = (chat: string) => {
    const name = chat.startsWith('U') ? 'Person' : 'Staff';

    return others.length > 1 ? `${name} …${chat.slice(-4)}` : name;
  };

  people.replaceChildren(
    ...[customer, ...others].map((chat) => {
      const count = unread.get(chat);
      const button = create(
        'button',
        {
          type: 'button',
          textContent: chat === customer ? 'Customer' : nameChat(chat),
          onclick() {
            openChat(chat);
            input.focus();
          },
        },
        ...(count ? [create('small', { textContent: `${count} new` })] : []),
      );

      if (chat === current) {
        button.setAttribute('aria-current', 'true');
      }

      return create('li', {}, button);
    }),
  );
  room.textContent = current === customer ? 'Your bot' : nameChat(current);
}

function openChat(chat: string) {
  current = chat;
  unread.delete(chat);
  input.placeholder = chat === customer ? 'Write as the customer' : 'Write as the staff';

  const earlier = readCurrent();
  const hint =
    chat === customer
      ? 'Say something to your bot.'
      : `Your bot wrote nothing here yet. The id of this group is ${chat}. Give it to your bot as the group of your staff.`;
  list.replaceChildren(
    create('li', {
      className: earlier.length > 0 ? 'day' : 'note',
      textContent: earlier.length > 0 ? 'Today' : hint,
    }),
  );

  for (const message of earlier) {
    show(message);
  }

  showPeople();
  showState();
}

const events = new EventSource('/sandbox/events');

events.addEventListener('open', () => {
  status.textContent = 'Connected';
});
events.addEventListener('error', () => {
  status.textContent = 'Not connected. Is `cf dev` running?';
});

// The server sends the people and all the messages again after each connection.
events.addEventListener('people', ({ data }: MessageEvent<string>) => {
  const isNew = customer !== (JSON.parse(data) as People).customer;
  ({ customer, group } = JSON.parse(data) as People);
  messages = [];
  unread.clear();
  openChat(isNew ? customer : current);
});

events.addEventListener('message', ({ data }: MessageEvent<string>) => {
  const message = JSON.parse(data) as ChatMessage;
  const isFirst = readCurrent().length === 0;
  messages.push(message);

  if (message.chat !== current) {
    unread.set(message.chat, (unread.get(message.chat) ?? 0) + 1);

    // The empty group leaves the list when the bot writes to another one.
    if (current !== customer && !listChats().includes(current)) {
      openChat(message.chat);
    } else {
      showPeople();
    }
  } else if (isFirst) {
    openChat(current);
  } else {
    show(message);
    showState();
  }
});

async function submit(text: string) {
  try {
    await send({ text });
  } catch {
    input.value ||= text;
  }
}

composer.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value;

  if (text.trim()) {
    input.value = '';
    void submit(text);
  }
});
