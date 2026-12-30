import { safe } from '#page/utils/safe';
import { type Action, LINK } from '#shared/action';
import type { Card, Edit } from '#shared/card';
import { IMAGE_HINT, IMAGE_TYPES } from '#shared/message';
import type { Problem } from '#shared/problem';
import type { Requests, Sent } from '#shared/protocol';

async function submit(
  path: string,
  body: BodyInit,
  type: string,
): ReturnType<typeof safe<Response>> {
  const [lost, response] = await safe(
    fetch(`/sandbox/${path}`, { method: 'POST', headers: { 'content-type': type }, body }),
  );

  if (lost) {
    return [new Error('This was not sent. Is `cf dev` still running?'), null];
  }

  if (response.ok) {
    return [null, response];
  }

  const [, answer] = await safe<{ message?: string }>(response.json());

  return [new Error(answer?.message ?? `The sandbox answered ${response.status}.`), null];
}

const post = <K extends keyof Requests>(name: K, body: Requests[K]) =>
  submit(name, JSON.stringify(body), 'application/json');

export const send = (chat: string, sent: Sent) => post('messages', { chat, ...sent });

export const sendImage = async (chat: string, file: File): ReturnType<typeof submit> =>
  IMAGE_TYPES.includes(file.type)
    ? submit(`images?chat=${encodeURIComponent(chat)}`, file, file.type)
    : [new Error(IMAGE_HINT), null];

export const follow = () => post('follow', {});

export const simulate = (problem: Problem) => post('problem', { problem });

async function postCard(...args: Parameters<typeof post>): ReturnType<typeof safe<Card>> {
  const [error, response] = await post(...args);

  return error ? [error, null] : safe<Card>(response.json());
}

export const saveCard = ({ file, name, version }: Card, edits: Edit[]) =>
  postCard('cards', { file, name, version, edits });

export const createCard = (name: string) => postCard('cards/new', { name });

export async function tap(chat: string, action: Action) {
  if (action.type === 'uri') {
    // A bot can send any text here, so only the links that LINE takes open.
    if (LINK.test(action.uri ?? '')) {
      window.open(action.uri, '_blank', 'noreferrer');
    }
  } else if (action.type === 'clipboard') {
    await safe(navigator.clipboard.writeText(action.clipboardText ?? ''));
  } else {
    await send(chat, { action });
  }
}
