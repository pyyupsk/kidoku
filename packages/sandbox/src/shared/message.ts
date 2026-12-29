export type Action = {
  type: string;
  label?: string;
  text?: string;
  data?: string;
  displayText?: string;
  uri?: string;
  clipboardText?: string;
};

type Column = {
  text: string;
  title?: string;
  thumbnailImageUrl?: string;
  imageBackgroundColor?: string;
  defaultAction?: Action;
  actions: Action[];
};

type ImageStyle = { imageAspectRatio?: string; imageSize?: string };

type Template = ImageStyle &
  (
    | ({ type: 'buttons' | 'confirm' } & Column)
    | { type: 'carousel'; columns: Column[] }
    | { type: 'image_carousel'; columns: { imageUrl: string; action: Action }[] }
  );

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

function convertColumn(column: Column, style: ImageStyle, layout = 'vertical') {
  const { text, title, thumbnailImageUrl, imageBackgroundColor, defaultAction, actions } = column;

  return {
    type: 'bubble',
    ...(thumbnailImageUrl && {
      hero: {
        type: 'image',
        url: thumbnailImageUrl,
        size: 'full',
        aspectRatio: style.imageAspectRatio === 'square' ? '1:1' : '1.51:1',
        aspectMode: style.imageSize === 'contain' ? 'fit' : 'cover',
        backgroundColor: imageBackgroundColor,
        action: defaultAction,
      },
    }),
    body: {
      type: 'box',
      layout: 'vertical',
      action: defaultAction,
      contents: [
        ...(title ? [{ type: 'text', text: title, weight: 'bold', wrap: true }] : []),
        { type: 'text', text, size: title ? 'sm' : 'md', wrap: true },
      ],
    },
    footer: {
      type: 'box',
      layout,
      contents: actions.map((action) => ({ type: 'button', height: 'sm', action })),
    },
    styles: { footer: { separator: true } },
  };
}

function convertImage({ imageUrl, action }: { imageUrl: string; action: Action }) {
  const label = {
    type: 'box',
    layout: 'vertical',
    position: 'absolute',
    offsetBottom: '12px',
    offsetStart: '12px',
    offsetEnd: '12px',
    paddingAll: '6px',
    cornerRadius: '16px',
    backgroundColor: '#00000080',
    contents: [{ type: 'text', text: action.label, size: 'sm', color: '#ffffff', align: 'center' }],
  };

  return {
    type: 'bubble',
    size: 'kilo',
    body: {
      type: 'box',
      layout: 'vertical',
      paddingAll: '0px',
      action,
      contents: [
        { type: 'image', url: imageUrl, size: 'full', aspectRatio: '1:1', aspectMode: 'cover' },
        ...(action.label ? [label] : []),
      ],
    },
  };
}

// LINE draws a template like a Flex card, so one renderer draws both.
function convertTemplate(template: Template) {
  switch (template.type) {
    case 'buttons':
      return convertColumn(template, template);
    case 'confirm':
      return convertColumn(template, template, 'horizontal');
    case 'carousel':
      return {
        type: 'carousel',
        contents: template.columns.map((column) => convertColumn(column, template)),
      };
    case 'image_carousel':
      return { type: 'carousel', contents: template.columns.map(convertImage) };
    default:
      return undefined;
  }
}

function readPicture({ type, previewImageUrl, originalContentUrl, stickerId }: LineMessage) {
  if (type === 'image' && previewImageUrl) {
    return { url: previewImageUrl, link: originalContentUrl };
  }

  return type === 'sticker'
    ? {
        url: `https://stickershop.line-scdn.net/stickershop/v1/sticker/${stickerId}/android/sticker.png`,
      }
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

// What a person sends, and the text that the chat shows for it.
export function readTap({ type, text, data, displayText }: Action) {
  switch (type) {
    case 'message':
      return { shown: text, content: { type: 'message', text: text ?? '' } as const };
    case 'postback':
      return {
        shown: displayText ?? text,
        content: { type: 'postback', data: data ?? '' } as const,
      };
    default:
      return null;
  }
}

// The types that a browser shows and that cannot run code, such as an SVG.
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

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
