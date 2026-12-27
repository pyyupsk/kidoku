import { validate } from 'line-flex-message-preview';

type Issue = ReturnType<typeof validate>[number];
type Detail = { message: string; property?: string };
type Rule = (value: unknown) => string | undefined;
type Rules = Record<string, Rule>;
type Fields = Record<string, unknown>;

export type Refusal = { message: string; details?: Detail[] };

const MAX_BUBBLE = 30 * 1024;
const MAX_CAROUSEL = 50 * 1024;

const segmenter = new Intl.Segmenter();

const measure = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const isMissing = (value: unknown) => value === undefined || value === null;

// LINE also takes a number where it wants a text.
function read(value: unknown) {
  if (typeof value === 'string') {
    return value;
  }

  return isMissing(value) ? '' : JSON.stringify(value);
}

// LINE counts what a reader sees as one character in some texts, and UTF-16 units in others.
const isLonger = (value: unknown, most: number) =>
  [...segmenter.segment(read(value))].length > most;

const optional =
  (rule: Rule): Rule =>
  (value) =>
    isMissing(value) ? undefined : rule(value);

// These rules are for the properties of a message.
const filled: Rule = (value) =>
  isMissing(value) || (typeof value === 'string' && value.trim() === '')
    ? 'May not be empty'
    : undefined;

const upTo =
  (most: number): Rule =>
  (value) =>
    read(value).length > most ? `Length must be between 0 and ${most}` : undefined;

const text =
  (most: number): Rule =>
  (value) =>
    filled(value) ?? upTo(most)(value);

const link: Rule = (value) =>
  text(2000)(value) ??
  (/^https:\/\/[!#-;=?-[\]_a-z~]+$/.test(read(value)) ? undefined : 'Must be a valid HTTPS URL');

const positive: Rule = (value) =>
  filled(value) ?? (Number(value) > 0 ? undefined : 'Must be a positive value');

const between =
  (most: number): Rule =>
  (value) =>
    filled(value) ??
    (Math.abs(Number(value)) <= most ? undefined : `Must be between -${most} and ${most}`);

const MESSAGES: Record<string, Rules> = {
  text: { text: text(5000) },
  textV2: { text: text(5000) },
  image: { originalContentUrl: link, previewImageUrl: link },
  video: { originalContentUrl: link, previewImageUrl: link, trackingId: optional(upTo(100)) },
  audio: { duration: positive, originalContentUrl: link },
  location: {
    address: text(100),
    latitude: between(90),
    longitude: between(180),
    title: text(100),
  },
  sticker: { packageId: filled, stickerId: filled },
  template: { altText: text(1500), template: filled },
  imagemap: { actions: filled, altText: text(1500), baseSize: filled, baseUrl: link },
  flex: { altText: text(1500), contents: filled },
  coupon: { couponId: filled },
};

// LINE does not name the coupon in its answer, but it takes one.
const TYPES = Object.keys(MESSAGES).filter((type) => type !== 'coupon');

// These rules are for the parts of a template and for the buttons.
const present: Rule = (value) =>
  isMissing(value) || value === '' ? 'must be specified' : undefined;

const words =
  (most: number): Rule =>
  (value) =>
    isLonger(value, most) ? `must not be longer than ${most} characters` : undefined;

const needed =
  (most: number): Rule =>
  (value) =>
    present(value) ?? words(most)(value);

const units =
  (most: number): Rule =>
  (value) =>
    present(value) ??
    (read(value).length > most ? `Size must be between 0 and ${most}` : undefined);

const line =
  (most: number): Rule =>
  (value) =>
    value === '' ? 'must be non-empty text' : needed(most)(value);

const list =
  (most: number): Rule =>
  (value) => {
    if (!Array.isArray(value)) {
      return 'must be specified';
    }

    if (value.length === 0) {
      return 'must be non-empty array';
    }

    return value.length > most ? `must not be more than ${most} items` : undefined;
  };

const picture: Rule = (value) =>
  line(2000)(value) ?? (read(value).startsWith('https://') ? undefined : 'invalid uri scheme');

const oneOf =
  (...values: string[]): Rule =>
  (value) =>
    values.includes(read(value)) ? undefined : 'Invalid JSON structure';

const color: Rule = (value) =>
  /^#[A-Fa-f0-9]{6}$/.test(read(value)) ? undefined : 'must match "^#[A-Fa-f0-9]{6}$"';

const address: Rule = (value) => {
  const problem = units(10_000)(value);

  if (problem) {
    return problem;
  }

  if (/\s/.test(read(value))) {
    return 'invalid uri';
  }

  return /^(https?|line|tel|mailto):/i.test(read(value)) ? undefined : 'invalid uri scheme';
};

const DATES: Record<string, RegExp> = {
  date: /^\d{4}-\d\d-\d\d$/,
  time: /^\d\d:\d\d$/,
  datetime: /^\d{4}-\d\d-\d\dT\d\d:\d\d$/i,
};

const ACTIONS: Record<string, Rules> = {
  postback: {
    data: units(300),
    displayText: optional(words(300)),
    inputOption: optional(oneOf('closeRichMenu', 'openRichMenu', 'openKeyboard', 'openVoice')),
    text: optional(words(300)),
  },
  message: { text: needed(300) },
  uri: { uri: address },
  datetimepicker: {
    data: units(300),
    mode: (value) => present(value) ?? oneOf(...Object.keys(DATES))(value),
  },
  clipboard: { clipboardText: units(1000) },
  camera: {},
  cameraRoll: {},
  location: {},
};

function checkFields(fields: Fields, rules: Rules, at: string): Detail[] {
  return Object.entries(rules).flatMap(([name, rule]) => {
    const message = rule(fields[name]);

    return message ? [{ property: `${at}${name}`, message }] : [];
  });
}

function checkAction(
  value: unknown,
  at: string,
  separator: '.' | '/',
  checkLabel: Rule = needed(20),
): Detail[] {
  const action = isObject(value) ? value : {};
  const rules = ACTIONS[String(action.type)];
  const label = checkLabel(rules && action.label);
  const found: Detail[] = [];

  if (!rules) {
    found.push({
      property: at,
      message: isObject(value) ? 'unknown action type' : 'must be specified',
    });
  }

  if (label) {
    found.push({ property: at, message: `\`label\` ${label}` });
  }

  if (action.text && action.displayText) {
    found.push({
      property: at,
      message: 'can not put `text` and `displayText` at same time.',
    });
  }

  // Only a quick reply takes a link with letters that are not encoded.
  if (action.type === 'uri' && separator === '/' && !/^[!-~]*$/.test(read(action.uri))) {
    found.push({ property: `${at}/uri`, message: 'Invalid action URI' });
  }

  const format = action.type === 'datetimepicker' && DATES[read(action.mode)];
  const date: Rule = (day) =>
    format && !format.test(read(day))
      ? 'invalid datetime format for the specified mode'
      : undefined;
  const dates = { initial: optional(date), max: optional(date), min: optional(date) };

  return [...found, ...checkFields(action, { ...dates, ...rules }, `${at}${separator}`)];
}

function checkActions(actions: unknown, at: string) {
  if (!Array.isArray(actions)) {
    return [];
  }

  return actions.some(isMissing)
    ? [{ property: at, message: 'cannot contain null elements' }]
    : actions.flatMap((action, index) => checkAction(action, `${at}/${index}`, '/'));
}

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

function checkTemplate(template: Fields): Detail[] {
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

const readPath = (value: unknown, path: string) =>
  path
    .split('/')
    .slice(1)
    .reduce<unknown>((part, key) => (isObject(part) ? part[key] : undefined), value);

// The library counts the marks of a Thai letter as characters, and LINE does not.
function isRefused(message: Fields, { path, severity, message: problem }: Issue) {
  const most = /at most (\d+) characters/.exec(problem)?.[1];

  return severity === 'error' && (!most || isLonger(readPath(message, path), Number(most)));
}

function checkFlex(message: Fields): Detail[] {
  const [kind, most] =
    isObject(message.contents) && message.contents.type === 'carousel'
      ? ['carousel', MAX_CAROUSEL]
      : ['bubble', MAX_BUBBLE];

  if (measure(message.contents) > most) {
    return [
      {
        message: `Too large flex message. The maximum size of JSON data that defines a ${kind} is ${most / 1024} KB.`,
      },
    ];
  }

  return validate(message)
    .filter((issue) => isRefused(message, issue))
    .map(({ path, message: problem }) => ({
      property: path.replace(/^\/contents/, '') || '/',
      message: problem,
    }));
}

function checkMessage(message: Fields, at: string): Detail[] {
  const rules = MESSAGES[String(message.type)];
  const { quickReply } = message;

  if (!rules) {
    return [
      {
        property: `${at}.type`,
        message:
          filled(message.type) ?? `Must be one of the following values: [${TYPES.join(', ')}]`,
      },
    ];
  }

  return [
    ...checkFields(message, rules, `${at}.`),
    ...(isObject(quickReply) ? checkQuickReply(quickReply, `${at}.quickReply.items`) : []),
  ];
}

function checkQuickReply({ items }: Fields, at: string): Detail[] {
  const problem = list(13)(items);

  if (problem || !Array.isArray(items)) {
    return [{ property: at, message: problem ?? '' }];
  }

  return items
    .filter(isObject)
    .flatMap((item, index) =>
      [
        checkFields(item, { imageUrl: optional(picture) }, `${at}[${index}].`),
        checkAction(item.action, `${at}[${index}].action`, '.'),
      ].flat(),
    );
}

function checkSender({ sender }: Fields): string | undefined {
  if (!isObject(sender)) {
    return undefined;
  }

  const name = read(sender.name);

  if (name.length > 20) {
    return 'sender.name length is invalid';
  }

  // LINE also refuses other words, but it does not say which.
  if (/line/i.test(name)) {
    return 'sender.name contains NG words';
  }

  return isMissing(sender.iconUrl) || !link(sender.iconUrl)
    ? undefined
    : 'sender.iconUrl must be a valid HTTPS URL';
}

function refuseBody(details: Detail[]): Refusal | undefined {
  return details.length > 0
    ? { message: `The request body has ${details.length} error(s)`, details }
    : undefined;
}

// Says why LINE refuses the messages. The rules and the words come from the answers of LINE.
export function checkMessages(messages: unknown): Refusal | undefined {
  if (isMissing(messages)) {
    return refuseBody([{ property: 'messages', message: 'May not be empty' }]);
  }

  if (!Array.isArray(messages)) {
    return { message: "The property, 'messages', in the request body is invalid" };
  }

  if (messages.length === 0 || messages.length > 5) {
    return refuseBody([{ property: 'messages', message: 'Size must be between 1 and 5' }]);
  }

  if (messages.some(isMissing)) {
    return refuseBody([{ property: 'messages', message: 'May not be empty' }]);
  }

  const wrong = messages.findIndex((message) => !isObject(message));

  if (wrong !== -1) {
    return { message: `The property, 'messages[${wrong}]', in the request body is invalid` };
  }

  const checked: Fields[] = messages;
  const refusal = refuseBody(
    checked.flatMap((message, index) => checkMessage(message, `messages[${index}]`)),
  );

  if (refusal) {
    return refusal;
  }

  for (const [index, message] of checked.entries()) {
    const details = [
      ...(isObject(message.template) ? checkTemplate(message.template) : []),
      ...(message.type === 'flex' ? checkFlex(message) : []),
    ];

    if (details.length > 0) {
      return { message: `A message (messages[${index}]) in the request body is invalid`, details };
    }
  }

  const problem = checked.map(checkSender).find(Boolean);

  return problem ? { message: problem } : undefined;
}
