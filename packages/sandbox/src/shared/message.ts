export type Action = {
  type: string;
  label?: string;
  text?: string;
  data?: string;
  displayText?: string;
  uri?: string;
  clipboardText?: string;
};

type Template = {
  type: string;
  text: string;
  title?: string;
  thumbnailImageUrl?: string;
  imageAspectRatio?: string;
  imageSize?: string;
  actions: Action[];
};

export type LineMessage = {
  type: string;
  text?: string;
  altText?: string;
  contents?: object;
  template?: Template;
  quickReply?: { items: { action: Action }[] };
};

// LINE draws these templates like a Flex card, so one renderer draws both.
function convertTemplate(template: Template) {
  const { type, text, title, thumbnailImageUrl, actions } = template;

  if (type !== 'buttons' && type !== 'confirm') {
    return undefined;
  }

  return {
    type: 'bubble',
    ...(thumbnailImageUrl && {
      hero: {
        type: 'image',
        url: thumbnailImageUrl,
        size: 'full',
        aspectRatio: template.imageAspectRatio === 'square' ? '1:1' : '1.51:1',
        aspectMode: template.imageSize === 'contain' ? 'fit' : 'cover',
      },
    }),
    body: {
      type: 'box',
      layout: 'vertical',
      contents: [
        ...(title ? [{ type: 'text', text: title, weight: 'bold', wrap: true }] : []),
        { type: 'text', text, size: title ? 'sm' : 'md', wrap: true },
      ],
    },
    footer: {
      type: 'box',
      layout: type === 'confirm' ? 'horizontal' : 'vertical',
      contents: actions.map((action) => ({ type: 'button', height: 'sm', action })),
    },
    styles: { footer: { separator: true } },
  };
}

export const readText = ({ type, text, altText }: LineMessage) => text ?? altText ?? `[${type}]`;

export function readMessage(message: LineMessage) {
  const { type, contents, template, quickReply } = message;

  return {
    text: readText(message),
    card: type === 'flex' ? contents : template && convertTemplate(template),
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

export type Content =
  | NonNullable<ReturnType<typeof readTap>>['content']
  | { type: 'follow'; isUnblocked: boolean };
