export type CardMessage = { type: 'flex'; altText: string; contents: object };

export type Card = {
  file: string;
  name: string;
  // Missing when the file gave an error.
  message?: CardMessage;
  error?: string;
  // Changes when the code of the card changes.
  version?: string;
  // Why LINE refuses the card.
  problems?: string[];
  // The values that code makes, which the page cannot change.
  locked?: string[];
  // Why the page cannot change the card at all.
  readOnly?: string;
};

// What the page can add to a card.
export const NEW_PARTS = {
  text: { type: 'text', text: 'Text', wrap: true },
  button: { type: 'button', action: { type: 'message', label: 'Button', text: 'Button' } },
  box: {
    type: 'box',
    layout: 'horizontal',
    contents: [
      { type: 'text', text: 'Left' },
      { type: 'text', text: 'Right', align: 'end' },
    ],
  },
  separator: { type: 'separator' },
};

export type NewPart = keyof typeof NEW_PARTS;

export type Edit =
  // Without a value, it removes the property.
  | { type: 'set'; path: string; value?: string | boolean }
  | { type: 'add'; path: string; kind: NewPart }
  // Changes places with the part before or after it.
  | { type: 'move'; path: string; by: 1 | -1 }
  | { type: 'remove'; path: string };

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null;

// A value that the bot gives to a card, such as {{total}}. A name can also be in Thai.
export const NAME = /\{\{([\p{ID_Continue}$]+)\}\}/u;

// Every second part of the split is a name.
export const listNames = (value: unknown) => [
  ...new Set(
    JSON.stringify(value)
      .split(NAME)
      .filter((_, index) => index % 2 === 1),
  ),
];

export const readPart = (message: unknown, path: string) =>
  path
    .split('/')
    .slice(1)
    .reduce<unknown>((part, key) => (isObject(part) ? part[key] : undefined), message);

// The path of the part around it, and its name or place there.
export function splitPath(path: string) {
  const end = path.lastIndexOf('/');

  return { parent: path.slice(0, end), key: path.slice(end + 1) };
}

export function applyEdits(message: CardMessage, edits: Edit[]) {
  const edited = structuredClone(message);

  for (const edit of edits) {
    const { parent, key } = splitPath(edit.path);
    const part = readPart(edited, parent);
    const index = Number(key);

    if (edit.type === 'set' && isObject(part)) {
      if (edit.value === undefined) {
        delete part[key];
      } else {
        part[key] = edit.value;
      }
    } else if (edit.type === 'add' && Array.isArray(part)) {
      part.splice(index, 0, structuredClone(NEW_PARTS[edit.kind]));
    } else if (edit.type === 'move' && Array.isArray(part)) {
      const [moved] = part.splice(index, 1) as unknown[];
      part.splice(index + edit.by, 0, moved);
    } else if (edit.type === 'remove' && Array.isArray(part)) {
      part.splice(index, 1);
    }
  }

  return edited;
}
