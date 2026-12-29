import { action, type FlexMessage } from 'kidoku';

export const track = action('track/:number');

export const orderCard = ({ number, total }: { number: string; total: string }): FlexMessage => ({
  type: 'flex',
  altText: `Order ${number}`,
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      contents: [{ type: 'text', text: `Total ${total}`, wrap: true }],
    },
    footer: {
      type: 'box',
      layout: 'vertical',
      contents: [
        {
          type: 'button',
          action: { type: 'postback', label: 'Track', data: track({ number }) },
        },
      ],
    },
  },
});
