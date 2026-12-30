import type { Action, readTap } from './action';
import { convertTemplate, type Template } from './template';

export type LineMessage = {
  type: string;
  text?: string;
  altText?: string;
  contents?: object;
  template?: Template;
  previewImageUrl?: string;
  originalContentUrl?: string;
  stickerId?: string;
  title?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  quickReply?: { items: { action: Action }[] };
};

export const findSticker = (id?: string) =>
  `https://stickershop.line-scdn.net/stickershop/v1/sticker/${id}/android/sticker.png`;

function readPicture({ type, previewImageUrl, originalContentUrl, stickerId }: LineMessage) {
  if (type === 'image' && previewImageUrl) {
    return { kind: 'image', url: previewImageUrl, link: originalContentUrl } as const;
  }

  return type === 'sticker'
    ? ({ kind: 'sticker', url: findSticker(stickerId) } as const)
    : undefined;
}

export function readText({ type, text, altText, title, address, ...rest }: LineMessage) {
  const place =
    type === 'location'
      ? [title, address].filter(Boolean).join('\n') || `${rest.latitude}, ${rest.longitude}`
      : '';

  return text ?? altText ?? (place || `[${type}]`);
}

export function readMessage(message: LineMessage) {
  const { type, contents, template, quickReply } = message;

  return {
    text: readText(message),
    card: type === 'flex' ? contents : template && convertTemplate(template),
    picture: readPicture(message),
    quickReply,
  };
}

type Shown = ReturnType<typeof readMessage>;

export type ChatMessage = {
  chat: string;
  from: 'user' | 'bot' | 'error';
  time: number;
} & Pick<Shown, 'text'> &
  Partial<Shown>;

// The types that a browser shows and that cannot run code, such as an SVG.
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
export const IMAGE_HINT = 'Pick a JPEG, PNG, GIF or WebP image.';

export type Sticker = { type: 'sticker'; packageId: string; stickerId: string };

export type Place = {
  type: 'location';
  title?: string;
  address?: string;
  latitude: number;
  longitude: number;
};

export type Content =
  | NonNullable<ReturnType<typeof readTap>>['content']
  | Sticker
  | Place
  | { type: 'image'; id: string }
  | { type: 'follow'; isUnblocked: boolean };
