import { expect, it } from 'vitest';

import type { Action } from '#shared/action';
import { readMessage } from '#shared/message';

const url = 'https://example.com/a.jpg';
const link: Action = { type: 'uri', label: 'Open', uri: 'https://example.com' };

const template = (parts: object) =>
  readMessage({ type: 'template', altText: 'Shop', template: parts as never });

it('shows the preview of an image, and links to the whole image', () => {
  expect(
    readMessage({ type: 'image', previewImageUrl: url, originalContentUrl: `${url}?full` }),
  ).toMatchObject({ text: '[image]', picture: { url, link: `${url}?full` } });
});

it('shows a sticker with the picture of LINE', () => {
  const { text, picture } = readMessage({ type: 'sticker', stickerId: '1988' });

  expect(text).toBe('[sticker]');
  expect(picture?.url).toMatch(/^https:\/\/stickershop\.line-scdn\.net\/.*\/1988\//);
  expect(picture?.link).toBeUndefined();
});

it('draws a carousel as Flex, with the image settings of the whole carousel', () => {
  const { card } = template({
    type: 'carousel',
    imageAspectRatio: 'square',
    imageSize: 'contain',
    columns: [
      { text: 'One', title: 'First', thumbnailImageUrl: url, actions: [link] },
      { text: 'Two', title: 'Second', thumbnailImageUrl: url, actions: [link] },
    ],
  });

  expect(card).toMatchObject({
    type: 'carousel',
    contents: [
      {
        hero: { url, aspectRatio: '1:1', aspectMode: 'fit' },
        body: { contents: [{ text: 'First' }, { text: 'One' }] },
        footer: { layout: 'vertical', contents: [{ action: link }] },
      },
      { body: { contents: [{ text: 'Second' }, { text: 'Two' }] } },
    ],
  });
});

it('does the default action for a tap on the image or the text', () => {
  const card = { text: 'One', thumbnailImageUrl: url, defaultAction: link, actions: [link] };
  const parts = { hero: { action: link }, body: { action: link } };

  expect(template({ type: 'buttons', ...card }).card).toMatchObject(parts);
  expect(template({ type: 'carousel', columns: [card] }).card).toMatchObject({
    contents: [parts],
  });
});

it('draws an image carousel as Flex, with a label only if the action has one', () => {
  const { card } = template({
    type: 'image_carousel',
    columns: [
      { imageUrl: url, action: link },
      { imageUrl: url, action: { type: 'postback', data: 'a' } },
    ],
  });
  const text = JSON.stringify(card);

  expect(card).toMatchObject({
    type: 'carousel',
    contents: [{ body: { action: link } }, { body: { action: { data: 'a' } } }],
  });
  expect(text.match(/"type":"image"/g)).toHaveLength(2);
  expect(text.match(/"type":"text"/g)).toHaveLength(1);
});

it('shows the type of a message that it cannot draw', () => {
  const message = readMessage({ type: 'video', previewImageUrl: url });

  expect(message).toMatchObject({ text: '[video]' });
  expect(message.picture).toBeUndefined();
});
