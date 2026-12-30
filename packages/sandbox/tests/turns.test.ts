import { expect, it } from 'vitest';

import { groupCalls, isUnresolved, readTurn, type Turn } from '#page/utils/turns';
import type { Call } from '#shared/call';

let time = 0;

const call = (kind: Call['kind'], more: Partial<Call> = {}): Call => {
  time += 100;

  return { id: time, kind, chat: 'U-1', path: '', time, status: 200, ...more };
};
const webhook = (replyToken: string, more?: Partial<Call>) =>
  call('text', { request: { events: [{ replyToken }] }, ...more });
const reply = (replyToken: string, more?: Partial<Call>) =>
  call('reply', { arrived: true, request: { replyToken }, ...more });
const refused = { status: 400, arrived: undefined };

it('puts an answer with its message, also when the messages mix', () => {
  const calls = [webhook('a'), webhook('b'), reply('b'), reply('a')];

  expect(groupCalls(calls)).toEqual([
    [calls[0], calls[3]],
    [calls[1], calls[2]],
  ]);
});

it('keeps a webhook that comes twice in one turn', () => {
  expect(groupCalls([webhook('a'), webhook('a'), reply('a')])).toHaveLength(1);
});

it('puts a call without a token with the message before it', () => {
  const calls = [call('push'), webhook('a'), call('push', { chat: 'C-1' }), webhook('b')];

  expect(groupCalls(calls)).toEqual([[calls[0]], [calls[1], calls[2]], [calls[3]]]);
});

it('takes any request that a bot sends', () => {
  const calls = [webhook('a'), call('reply', { request: null }), call('reply', { request: 'x' })];

  expect(groupCalls(calls)).toEqual([calls]);
});

it('says when the answer came', () => {
  expect(readTurn([webhook('a'), reply('a')])).toEqual({ state: 'answered', after: 100 });
  expect(readTurn([webhook('a'), reply('a', refused)])).toEqual({ state: 'failed' });
  expect(readTurn([webhook('a', { status: 500 })])).toEqual({ state: 'failed' });
  expect(readTurn([webhook('a')])).toEqual({ state: 'silent' });
});

it('takes a push that LINE already had as an answer, not as a failure', () => {
  const late = call('push', { status: undefined, arrived: true });
  const again = call('push', { status: 409 });

  expect(readTurn([webhook('a'), late, again])).toMatchObject({ state: 'answered' });
  expect(isUnresolved([again])).toBe(false);
});

it('counts an answer that arrived although the bot did not wait for LINE', () => {
  const calls: Turn = [webhook('a'), reply('a', { status: undefined }), reply('a', refused)];

  expect(readTurn(calls)).toEqual({ state: 'answered', after: 100 });
});

it('does not count a push to another chat as the answer', () => {
  const staff = call('push', { chat: 'C-1', arrived: true });

  expect(readTurn([webhook('a'), staff])).toEqual({ state: 'silent' });
  expect(readTurn([webhook('a'), call('push', { arrived: true })])).toMatchObject({
    state: 'answered',
  });
});

it('counts a failed message only until its answer arrives', () => {
  const failed = reply('a', refused);
  const staff = call('push', { chat: 'C-1', ...refused });

  expect(isUnresolved([webhook('a'), failed])).toBe(true);
  expect(isUnresolved([webhook('a'), failed, reply('a')])).toBe(false);
  expect(isUnresolved([webhook('a'), staff])).toBe(true);
  expect(isUnresolved([webhook('a')])).toBe(false);
});
