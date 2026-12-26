import type { messagingApi } from '@line/bot-sdk';

type Box = messagingApi.FlexBox;

type Button = { label: string; data: string };

const GREY = '#5B6470';
const MAX_ALT_TEXT = 400;

function createText(text: string, style: Partial<messagingApi.FlexText> = {}): Box['contents'] {
  // LINE refuses a card that has an empty text.
  return text.trim() ? [{ type: 'text', text, wrap: true, color: '#111111', ...style }] : [];
}

export function createBody(card: {
  label: string;
  title: string;
  message: { label: string; text: string };
  note: string;
}): Box {
  const text = createText(card.message.text, { size: 'sm', maxLines: 8 });
  const message: Box = {
    type: 'box',
    layout: 'vertical',
    margin: 'lg',
    paddingAll: 'md',
    cornerRadius: 'md',
    backgroundColor: '#F3F5F7',
    contents: [...createText(card.message.label, { size: 'xs', color: GREY }), ...text],
  };

  return {
    type: 'box',
    layout: 'vertical',
    contents: [
      ...createText(card.label, { size: 'xs', color: GREY }),
      ...createText(card.title, { size: 'lg', weight: 'bold' }),
      ...(text.length > 0 ? [message] : []),
      ...createText(card.note, { size: 'xs', color: GREY, margin: 'lg' }),
    ],
  };
}

// The green button is on the right.
export function createCard(
  altText: string,
  body: Box,
  { left, right }: { left: Button; right: Button },
): messagingApi.Message {
  const buttons = [
    { ...left, style: 'secondary', color: '#E3E6EA' },
    { ...right, style: 'primary', color: '#0B7A3B' },
  ] as const;

  return {
    type: 'flex',
    altText: altText.slice(0, MAX_ALT_TEXT),
    contents: {
      type: 'bubble',
      body,
      footer: {
        type: 'box',
        layout: 'horizontal',
        spacing: 'sm',
        contents: buttons.map(({ label, data, style, color }) => ({
          type: 'button',
          height: 'sm',
          adjustMode: 'shrink-to-fit',
          style,
          color,
          action: { type: 'postback', label, data },
        })),
      },
    },
  };
}
