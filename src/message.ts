import type { messagingApi } from '@line/bot-sdk';

type Links = Record<string, string>;

function toActions(links: Links) {
  return Object.entries(links).map(([label, target]): messagingApi.Action =>
    /^(https?|tel|line):/i.test(target)
      ? { type: 'uri', label, uri: target }
      : { type: 'postback', label, data: target, displayText: label },
  );
}

/** An image message. `url` must start with `https://`. */
export function image(url: string): messagingApi.Message {
  return { type: 'image', originalContentUrl: url, previewImageUrl: url };
}

/** A text with quick replies, which disappear after a tap. `links` maps a label to a URL or to postback data. */
export function choices(text: string, links: Links): messagingApi.Message {
  const items = toActions(links).map((action) => ({ type: 'action', action }));

  return { type: 'text', text, quickReply: { items } };
}

/** A card with buttons, which stays in the chat. `links` maps a label to a URL or to postback data. */
export function buttons(text: string, links: Links): messagingApi.Message {
  return {
    type: 'template',
    altText: text,
    template: { type: 'buttons', text, actions: toActions(links) },
  };
}
