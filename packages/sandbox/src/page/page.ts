import type { ChatMessage } from '#lib/chats';

function find<T extends Element>(selector: string, type: new () => T): T {
  const element = document.querySelector(selector);

  if (!(element instanceof type)) {
    throw new TypeError(`The page has no ${selector}.`);
  }

  return element;
}

const list = find('#messages', HTMLOListElement);
const status = find('#status', HTMLOutputElement);
const composer = find('#composer', HTMLFormElement);
const input = find('#composer input', HTMLInputElement);
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

function show({ from, text, time }: ChatMessage) {
  const item = document.createElement('li');
  const bubble = document.createElement('p');
  const sent = document.createElement('time');
  item.className = from;
  bubble.textContent = text;
  sent.textContent = clock.format(time);
  sent.dateTime = new Date(time).toISOString();
  item.append(bubble, sent);
  list.append(item);
  list.scrollTop = list.scrollHeight;
}

const events = new EventSource('/sandbox/events');

// The server sends the whole chat again after each connection.
events.addEventListener('open', () => {
  list.replaceChildren();
  status.textContent = 'Connected';
});
events.addEventListener('error', () => {
  status.textContent = 'Not connected. Is `cf dev` running?';
});
events.addEventListener('message', ({ data }: MessageEvent<string>) => show(JSON.parse(data)));

async function send(text: string) {
  try {
    await fetch('/sandbox/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
    });
  } catch {
    input.value ||= text;
  }
}

composer.addEventListener('submit', (event) => {
  event.preventDefault();
  const text = input.value;

  if (text.trim()) {
    input.value = '';
    void send(text);
  }
});
