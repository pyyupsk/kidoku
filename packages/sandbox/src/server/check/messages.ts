import { type Fields, isObject } from '#shared/json';
import type { Detail, Refusal } from '#shared/refusal';

import { checkAction } from './actions';
import { checkFlex } from './flex';
import {
  checkFields,
  isMissing,
  list,
  optional,
  picture,
  read,
  type Rule,
  type Rules,
} from './rules';
import { checkTemplate } from './templates';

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
