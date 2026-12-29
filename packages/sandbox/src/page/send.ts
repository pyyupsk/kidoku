import type { Card, Edit } from '#shared/card';
import type { Action } from '#shared/message';
import type { Problem } from '#shared/problem';

function post(path: string, body: object) {
  return fetch(`/sandbox/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export const send = (chat: string, body: { text: string } | { action: Action }) =>
  post('messages', { chat, ...body });

export async function saveCard({ file, name, version }: Card, edits: Edit[]) {
  const response = await post('cards', { file, name, version, edits });
  const answer: unknown = await response.json();

  if (!response.ok) {
    throw new Error((answer as { message: string }).message);
  }

  return answer as Card;
}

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
