import type { Action } from './action';

type Column = {
  text: string;
  title?: string;
  thumbnailImageUrl?: string;
  imageBackgroundColor?: string;
  defaultAction?: Action;
  actions: Action[];
};

type ImageStyle = { imageAspectRatio?: string; imageSize?: string };

export type Template = ImageStyle &
  (
    | ({ type: 'buttons' | 'confirm' } & Column)
    | { type: 'carousel'; columns: Column[] }
    | { type: 'image_carousel'; columns: { imageUrl: string; action: Action }[] }
  );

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
export function convertTemplate(template: Template) {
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
