import { type CardMessage, type Edit, type NewPart, readPart, splitPath } from '#shared/card';

type Part = {
  type?: string;
  text?: string;
  altText?: string;
  layout?: string;
  action?: { type?: string; label?: string };
  contents?: unknown;
};

type Row = { path: string; title: string; text?: string; depth: number };

export type Field = {
  key: string;
  label: string;
  kind?: 'long' | 'switch' | 'color';
  options?: string[];
  // LINE refuses the part without it, so an empty value stays.
  isNeeded?: true;
};

export const TITLES: Record<string, string> = {
  bubble: 'Bubble',
  carousel: 'Carousel',
  box: 'Box',
  text: 'Text',
  span: 'Span',
  button: 'Button',
  image: 'Image',
  icon: 'Icon',
  video: 'Video',
  separator: 'Line',
  filler: 'Filler',
};

const BLOCKS = ['header', 'hero', 'body', 'footer'];

const SPACES = ['none', 'xs', 'sm', 'md', 'lg', 'xl', 'xxl'];
const SIZES = ['xxs', 'xs', 'sm', 'md', 'lg', 'xl', 'xxl', '3xl', '4xl', '5xl'];

const text: Field = { key: 'text', label: 'Text', kind: 'long', isNeeded: true };
const size: Field = { key: 'size', label: 'Size', options: SIZES };
const weight: Field = { key: 'weight', label: 'Weight', options: ['regular', 'bold'] };
const color: Field = { key: 'color', label: 'Color', kind: 'color' };
const margin: Field = { key: 'margin', label: 'Space before', options: SPACES };
const url: Field = { key: 'url', label: 'Link to the picture', isNeeded: true };

const FIELDS: Record<string, Field[]> = {
  flex: [{ key: 'altText', label: 'Text in the chat list', kind: 'long', isNeeded: true }],
  bubble: [
    {
      key: 'size',
      label: 'Size',
      options: ['nano', 'micro', 'deca', 'hecto', 'kilo', 'mega', 'giga'],
    },
  ],
  box: [
    {
      key: 'layout',
      label: 'Direction',
      options: ['vertical', 'horizontal', 'baseline'],
      isNeeded: true,
    },
    { key: 'spacing', label: 'Space between', options: SPACES },
    { key: 'paddingAll', label: 'Padding', options: SPACES },
    { key: 'backgroundColor', label: 'Background', kind: 'color' },
    { key: 'cornerRadius', label: 'Corners', options: SPACES },
    margin,
  ],
  text: [
    text,
    size,
    weight,
    color,
    { key: 'align', label: 'Align', options: ['start', 'center', 'end'] },
    { key: 'wrap', label: 'More than one line', kind: 'switch' },
    margin,
  ],
  span: [text, size, weight, color],
  button: [
    { key: 'style', label: 'Style', options: ['primary', 'secondary', 'link'] },
    color,
    { key: 'height', label: 'Height', options: ['sm', 'md'] },
    margin,
  ],
  image: [
    url,
    { key: 'size', label: 'Size', options: [...SIZES, 'full'] },
    { key: 'aspectRatio', label: 'Shape, such as 20:13' },
    { key: 'aspectMode', label: 'Fit', options: ['cover', 'fit'] },
    margin,
  ],
  icon: [url, size, margin],
  separator: [color, margin],
};

const ACTIONS: Record<string, Field[]> = {
  message: [{ key: 'action/text', label: 'Sends', isNeeded: true }],
  postback: [
    { key: 'action/data', label: 'Data', isNeeded: true },
    { key: 'action/displayText', label: 'Shows in the chat' },
  ],
  uri: [{ key: 'action/uri', label: 'Opens', isNeeded: true }],
};

const readType = (message: CardMessage, path: string) =>
  readPart(message, path) as Part | undefined;

export function listFields(message: CardMessage, path: string) {
  const { type = '', action, contents } = readType(message, path) ?? {};
  const fields = FIELDS[type] ?? [];

  return [
    ...(action ? [{ key: 'action/label', label: 'Label', isNeeded: true as const }] : []),
    ...(ACTIONS[action?.type ?? ''] ?? []),
    // The spans of a text take the place of its own words.
    ...(type === 'text' && contents ? fields.filter((field) => field !== text) : fields),
  ];
}

type Place = { path: string; label: string; isRow?: boolean };

const isRow = (part?: Part) => part?.type === 'box' && part.layout !== 'vertical';

function findInside(message: CardMessage, path: string): Place[] {
  const part = readType(message, path);

  if (part?.type !== 'box' || !Array.isArray(part.contents)) {
    return [];
  }

  const label = isRow(part) ? 'In this row' : 'Inside this box';

  return [{ path: `${path}/contents/${part.contents.length}`, label, isRow: isRow(part) }];
}

function findAfter(message: CardMessage, path: string): Place[] {
  const { parent, key } = splitPath(path);
  const around = splitPath(parent).parent;
  const box = readType(message, around);

  if (box?.type !== 'box' || !parent.endsWith('/contents')) {
    return [];
  }

  const next = `${parent}/${Number(key) + 1}`;

  if (isRow(box)) {
    return [...findAfter(message, around), { path: next, label: 'Beside it', isRow: true }];
  }

  const label = isRow(readType(message, path)) ? 'Below this row' : 'Below this part';

  return [{ path: next, label }];
}

// Where a new part can go. A place in a row comes last, because a row has little room.
export function listPlaces(message: CardMessage, path: string): Place[] {
  if (readType(message, path)?.type === 'bubble') {
    const [end] = findInside(message, `${path}/body`);

    return end ? [{ path: end.path, label: 'At the end of the card' }] : [];
  }

  return [...findInside(message, path), ...findAfter(message, path)].toSorted(
    (a, b) => Number(a.isRow ?? false) - Number(b.isRow ?? false),
  );
}

// LINE takes only words and icons in a baseline box.
export function listNewParts(message: CardMessage, place: string): NewPart[] {
  const box = readType(message, splitPath(splitPath(place).parent).parent);

  return box?.layout === 'baseline' ? ['text'] : ['text', 'button', 'box', 'separator'];
}

export function nameRow(message: CardMessage, path: string) {
  const type = readType(message, path)?.type ?? '';
  const key = path.slice(path.lastIndexOf('/') + 1);

  if (BLOCKS.includes(key)) {
    return key.charAt(0).toUpperCase() + key.slice(1);
  }

  return path === '' ? 'Message' : (TITLES[type] ?? type);
}

// Each part of the card, from the top to the bottom.
export function listRows(message: CardMessage, path = '', depth = 0): Row[] {
  const part = readType(message, path);

  if (!part) {
    return [];
  }

  const { contents, action } = part;
  const children = Array.isArray(contents)
    ? contents.map((_, index) => `${path}/contents/${index}`)
    : BLOCKS.filter((block) => block in part).map((block) => `${path}/${block}`);

  return [
    {
      path,
      title: nameRow(message, path),
      text: part.altText ?? part.text ?? action?.label,
      depth,
    },
    ...(path === '' ? listRows(message, '/contents', 0) : []),
    ...children.flatMap((child) => listRows(message, child, depth + 1)),
  ];
}

// Another text that has the same words, such as what a button sends. It changes together with this one.
export function findTwin(message: CardMessage, path: string, locked: string[] = []) {
  const { parent, key } = splitPath(path);
  const value = readPart(message, path);
  const isText = key === 'text' && readType(message, parent)?.type === 'text';
  const twins = [
    ...(key === 'label' ? [`${parent}/text`, `${parent}/displayText`] : []),
    ...(isText ? ['/altText'] : []),
  ];

  return twins.find((twin) => value && readPart(message, twin) === value && !locked.includes(twin));
}

// Letters that someone types one after the other are one edit, so Undo takes the whole word.
export function addEdit(edits: Edit[], edit: Edit) {
  const last = edits.at(-1);
  const isSame = last?.type === 'set' && edit.type === 'set' && last.path === edit.path;

  // A text can be empty for a moment, and then it has no twin.
  const also = isSame ? { also: last.also } : {};

  return [...(isSame ? edits.slice(0, -1) : edits), { ...edit, ...also }];
}

// Moves a part one place, and says where it is then.
export function movePart(message: CardMessage, path: string, by: 1 | -1) {
  const { parent, key } = splitPath(path);
  const siblings = readPart(message, parent);
  const index = Number(key) + by;

  return Array.isArray(siblings) && index >= 0 && index < siblings.length
    ? { edit: { type: 'move', path, by } as const, path: `${parent}/${index}` }
    : undefined;
}

// Removes a part, and says which part is around it.
export function removePart(message: CardMessage, path: string) {
  const { parent } = splitPath(path);

  return Array.isArray(readPart(message, parent))
    ? { edit: { type: 'remove', path } as const, path: splitPath(parent).parent }
    : undefined;
}

export type Change = { edit: Edit; path: string };
