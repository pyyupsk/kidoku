import { type Fields, isObject } from '#shared/json';
import type { Detail } from '#shared/refusal';

import { checkAction, checkActions } from './actions';
import { checkFields, line, list, oneOf, optional, picture, read, type Rule, words } from './rules';

const color: Rule = (value) =>
  /^#[A-Fa-f0-9]{6}$/.test(read(value)) ? undefined : 'must match "^#[A-Fa-f0-9]{6}$"';

// A buttons template and a column of a carousel have the same parts.
function checkCard(card: Fields, at: string, most: { text: number; actions: number }) {
  const length = card.title || card.thumbnailImageUrl ? 60 : most.text;

  return [
    ...checkFields(
      card,
      {
        actions: list(most.actions),
        imageAspectRatio: optional(oneOf('rectangle', 'square')),
        imageBackgroundColor: optional(color),
        imageSize: optional(oneOf('cover', 'contain')),
        text: line(length),
        thumbnailImageUrl: optional(picture),
        title: optional(line(40)),
      },
      `${at}/`,
    ),
    ...checkActions(card.actions, `${at}/actions`),
  ];
}

const readParts = ({ actions, title, thumbnailImageUrl }: Fields) =>
  [Array.isArray(actions) && actions.length, !title, !thumbnailImageUrl].join();

export function checkTemplate(template: Fields): Detail[] {
  const { type, actions } = template;
  const columns = Array.isArray(template.columns) ? template.columns.filter(isObject) : [];

  switch (type) {
    case 'buttons':
      return checkCard(template, 'template', { text: 160, actions: 4 });
    case 'confirm':
      return [
        ...checkFields(template, { text: line(240) }, 'template/'),
        ...(Array.isArray(actions) && actions.length === 2
          ? []
          : [{ property: 'template/actions', message: 'must be 2 items' }]),
        ...checkActions(actions, 'template/actions'),
      ];
    case 'carousel':
      return [
        ...(new Set(columns.map(readParts)).size === 1
          ? []
          : [
              {
                property: 'template',
                message:
                  'The use of image, title and the number of actions should be consistent for all columns.',
              },
            ]),
        ...checkFields(template, { columns: list(10) }, 'template/'),
        ...columns.flatMap((column, index) =>
          checkCard(column, `template/columns/${index}`, { text: 120, actions: 3 }),
        ),
      ];
    case 'image_carousel':
      return [
        ...checkFields(template, { columns: list(10) }, 'template/'),
        ...columns.flatMap((column, index) => {
          const at = `template/columns/${index}`;

          return [
            checkFields(column, { imageUrl: picture }, `${at}/`),
            checkAction(column.action, `${at}/action`, '/', optional(words(12))),
          ].flat();
        }),
      ];
    default:
      return [{ property: 'template', message: 'unknown template type' }];
  }
}
