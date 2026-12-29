import type { FlexMessage } from 'kidoku';

export const hoursCard: FlexMessage = {
  type: 'flex',
  altText: 'Opening hours',
  contents: {
    type: 'bubble',
    body: { type: 'box', layout: 'vertical', contents: [{ type: 'text', text: '9:00 to 18:00' }] },
  },
};

export const itemsCard = ({ items }: { items: string[] }): FlexMessage => ({
  type: 'flex',
  altText: 'Items',
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      contents: items.map((text) => ({ type: 'text', text })),
    },
  },
});
