import { action, type FlexMessage } from 'kidoku';

export const size = action('size/:size');

export const orderCard = ({ item }: { item: string }): FlexMessage => ({
  type: 'flex',
  altText: `Which size of ${item}?`,
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: [
        { type: 'text', text: item, weight: 'bold', size: 'xl', wrap: true },
        { type: 'text', text: 'Which size?', color: '#5B6470' },
      ],
    },
    footer: {
      type: 'box',
      layout: 'horizontal',
      spacing: 'sm',
      contents: [
        {
          type: 'button',
          style: 'primary',
          color: '#0B7A3B',
          action: { type: 'postback', label: 'S', data: size({ size: 'S' }), displayText: 'S' },
        },
        {
          type: 'button',
          style: 'primary',
          color: '#0B7A3B',
          action: { type: 'postback', label: 'M', data: size({ size: 'M' }), displayText: 'M' },
        },
      ],
    },
  },
});
