import { expect, it, vi } from 'vitest';

import { countWaiting, mockLine, readSent, send, textEvent } from './support';

it.each([
  { text: 'ping', answer: 'pong' },
  { text: ' Ping ', answer: 'pong' },
  { text: 'ping me', answer: 'You said: ping me' },
])('answers "$text" with "$answer"', async ({ text, answer }) => {
  const line = mockLine();

  await send([textEvent(text, { type: 'user', userId: `customer-${text}` })]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());
  expect(readSent(line)[0].messages).toEqual([{ type: 'text', text: answer }]);
});

const customer = { type: 'user', userId: 'customer' };

function tapEvent(data: string) {
  const { message: _, ...event } = textEvent(data, customer);

  return { ...event, type: 'postback', postback: { data } };
}

async function readAnswer(event: object) {
  const line = mockLine();

  await send([event]);

  await vi.waitFor(() => expect(line).toHaveBeenCalledOnce());

  return readSent(line)[0].messages;
}

it('greets a new friend', async () => {
  const { message: _, ...event } = textEvent('follow', customer);

  expect(await readAnswer({ ...event, type: 'follow' })).toEqual([
    { type: 'text', text: 'ขอบคุณที่เพิ่มเพื่อนครับ' },
  ]);
});

it('sends a list as separate messages', async () => {
  expect(await readAnswer(textEvent('เมนู', customer))).toEqual([
    { type: 'text', text: 'เมนูวันนี้ครับ' },
    {
      type: 'image',
      originalContentUrl: 'https://example.com/menu.jpg',
      previewImageUrl: 'https://example.com/menu.jpg',
    },
  ]);
});

it('stays quiet when the answer is null', async () => {
  const line = mockLine();

  await send([textEvent('ขอบคุณ', { type: 'user', userId: 'quiet' })]);

  await vi.waitFor(async () => expect(await countWaiting('quiet')).toBe(0));
  expect(line).not.toHaveBeenCalled();
});

it('opens links from buttons', async () => {
  const [message] = await readAnswer(textEvent('ติดต่อ', customer));

  expect(message).toMatchObject({ type: 'template', altText: 'ติดต่อร้าน' });
  expect(message.template).toEqual({
    type: 'buttons',
    text: 'ติดต่อร้าน',
    actions: [
      { type: 'uri', label: 'โทร', uri: 'tel:021234567' },
      { type: 'uri', label: 'เว็บ', uri: 'https://example.com' },
    ],
  });
});

it.each(['เสื้อ ดำ', 'เสื้อ/กางเกง', 'เสื้อ 50%', 'เสื้อ %2F'])('takes an order for "%s"', async (item) => {
  const [question] = await readAnswer(textEvent(`สั่ง ${item}`, customer));
  const [, medium] = question.quickReply.items;

  expect(question.text).toBe(`${item} ไซซ์ไหนครับ`);
  expect(medium.action).toMatchObject({ type: 'postback', label: 'M', displayText: 'M' });

  vi.restoreAllMocks();

  expect(await readAnswer(tapEvent(medium.action.data))).toEqual([
    { type: 'text', text: `รับ ${item} ไซซ์ M แล้วครับ` },
  ]);
});

it.each([
  { message: { type: 'sticker', id: '7' }, answer: 'น่ารักครับ' },
  { message: { type: 'image', id: '8' }, answer: 'ได้รับรูป 8 แล้วครับ' },
])('answers a message of type $message.type', async ({ message, answer }) => {
  const event = { ...textEvent(message.type, customer), message };

  expect(await readAnswer(event)).toEqual([{ type: 'text', text: answer }]);
});

it.each([
  { userId: 'U-staff', answer: 'วันนี้ขายได้ 12 ตัว' },
  { userId: 'customer', answer: 'เฉพาะพนักงานครับ' },
])('tells $userId "$answer"', async ({ userId, answer }) => {
  expect(await readAnswer(textEvent('ยอดขาย', { type: 'user', userId }))).toEqual([
    { type: 'text', text: answer },
  ]);
});
