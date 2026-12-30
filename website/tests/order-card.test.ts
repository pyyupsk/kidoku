import { readFileSync } from 'node:fs';

import { orderCard } from '@repo/packages/create-kidoku/template/cards/order.ts';
import type { CardMessage } from '@repo/packages/sandbox/src/shared/card.ts';
import { expect, it, vi } from 'vitest';

import { answer } from '#lib/bot.ts';
import sample from '#lib/order-card.json';

vi.mock('cloudflare:workers', () => ({ DurableObject: Object })); // only Workers have it

it('has the card that a new bot has', () => {
  expect(sample.message).toEqual(orderCard({ item: '{{item}}' }));
});

it('answers with the texts that a new bot has', () => {
  const template = readFileSync('../packages/create-kidoku/template/src/index.ts', 'utf8');
  const card = sample.message as CardMessage;
  const say = (text: string) => answer({ type: 'message', text }, card).text;

  expect(template).toContain(
    `.follow('${answer({ type: 'follow', isUnblocked: false }, card).text}')`,
  );
  expect(template).toContain(`.text('ping', '${say('ping')}')`);
  expect(template).toContain(String(say('${event.message.text}')));
  expect(template).toContain(
    String(answer({ type: 'postback', data: 'size/${params.size}' }, card).text),
  );
});
