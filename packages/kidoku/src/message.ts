import type { messagingApi } from '@line/bot-sdk';

import {
  type Buttons,
  checkButtons,
  checkLength,
  checkLink,
  type Https,
  type Short,
} from '#utils/limits';

type Links = Record<string, string>;

function toActions(links: Links) {
  return Object.entries(links).map(([label, target]) =>
    /^(https?|tel|line):/i.test(target)
      ? { type: 'uri' as const, label, uri: target }
      : { type: 'postback' as const, label, data: target, displayText: label },
  );
}

/** An image message. `url` must start with `https://`. */
export function image<const U extends string>(url: Https<U>): messagingApi.Message {
  if (!url.startsWith('https://')) {
    throw new TypeError(`kidoku: LINE needs an image URL that starts with https://, not "${url}".`);
  }

  checkLink(url);

  return { type: 'image', originalContentUrl: url, previewImageUrl: url };
}

/**
 * A text with 1 to 13 quick replies, which disappear after a tap. `links` maps a label of up to 20
 * characters to a URL or to postback data.
 */
export function choices<const L extends Links>(
  text: string,
  links: Buttons<L, 13>,
): messagingApi.Message {
  checkButtons(links as Links, 13);
  const items = toActions(links as Links).map((action) => ({ type: 'action', action }));

  return { type: 'text', text, quickReply: { items } };
}

/**
 * A card with 1 to 4 buttons, which stays in the chat. `text` has up to 160 characters. `links` maps
 * a label of up to 20 characters to a URL or to postback data.
 */
export function buttons<const T extends string, const L extends Links>(
  text: Short<T, 160>,
  links: Buttons<L, 4>,
): messagingApi.Message {
  checkLength(text, 160, 'the text above buttons');
  checkButtons(links as Links, 4);
  const actions = toActions(links as Links);

  for (const action of actions) {
    if (action.type === 'uri') {
      checkLink(action.uri);
    }
  }

  return { type: 'template', altText: text, template: { type: 'buttons', text, actions } };
}
