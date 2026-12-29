import { safe } from '#page/utils/safe';
import type { Card, Edit } from '#shared/card';
import { type Action, IMAGE_TYPES, type Place, type Sticker } from '#shared/message';
import type { Problem } from '#shared/problem';

function post(path: string, body: object) {
  return fetch(`/sandbox/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

type Sent = { text: string } | { action: Action } | { message: Sticker | Place };

export const send = (chat: string, body: Sent) => post('messages', { chat, ...body });

// Returns what is wrong with the file.
export async function sendImage(chat: string, file: File) {
  if (!IMAGE_TYPES.includes(file.type)) {
    return 'Pick a JPEG, PNG, GIF or WebP image.';
  }

  const [error] = await safe(
    fetch(`/sandbox/images?chat=${encodeURIComponent(chat)}`, {
      method: 'POST',
      headers: { 'content-type': file.type },
      body: file,
    }),
  );

  return error ? 'The image was not sent. Is `cf dev` still running?' : '';
}

async function postCard(path: string, body: object): ReturnType<typeof safe<Card>> {
  const [lost, response] = await safe(post(path, body));

  if (lost) {
    return [lost, null];
  }

  const [broken, answer] = await safe<unknown>(response.json());

  if (broken) {
    return [broken, null];
  }

  return response.ok
    ? [null, answer as Card]
    : [new Error((answer as { message: string }).message), null];
}

export const saveCard = ({ file, name, version }: Card, edits: Edit[]) =>
  postCard('cards', { file, name, version, edits });

export const createCard = (name: string) => postCard('cards/new', { name });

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
