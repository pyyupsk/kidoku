import type { Action } from '#shared/message';
import type { Problem } from '#shared/problem';

async function post(path: string, body: object) {
  await fetch(`/sandbox/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const send = (chat: string, body: { text: string } | { action: Action }) =>
  post('messages', { chat, ...body });

export const follow = () => post('follow', {});

export const simulate = (problem: Problem) => post('problem', { problem });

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
