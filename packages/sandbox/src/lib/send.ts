import type { Action } from '#utils/message';

export async function send(chat: string, body: { text: string } | { action: Action }) {
  await fetch('/sandbox/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat, ...body }),
  });
}

export async function tap(chat: string, action: Action) {
  if (action.type === 'uri') {
    // A bot can send any text here, so only the links that LINE takes open.
    if (/^(https?|tel|mailto|line):/i.test(action.uri ?? '')) {
      window.open(action.uri, '_blank', 'noreferrer');
    }
  } else if (action.type === 'clipboard') {
    await navigator.clipboard.writeText(action.clipboardText ?? '');
  } else {
    await send(chat, { action });
  }
}
