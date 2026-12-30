import { LINK } from '#shared/action';
import { isObject } from '#shared/json';
import type { Detail } from '#shared/refusal';

import {
  checkFields,
  isMissing,
  needed,
  oneOf,
  optional,
  present,
  read,
  type Rule,
  type Rules,
  words,
} from './rules';

const units =
  (most: number): Rule =>
  (value) =>
    present(value) ??
    (read(value).length > most ? `Size must be between 0 and ${most}` : undefined);

const address: Rule = (value) => {
  const problem = units(10_000)(value);

  if (problem) {
    return problem;
  }

  if (/\s/.test(read(value))) {
    return 'invalid uri';
  }

  return LINK.test(read(value)) ? undefined : 'invalid uri scheme';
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

export function checkAction(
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

export function checkActions(actions: unknown, at: string) {
  if (!Array.isArray(actions)) {
    return [];
  }

  return actions.some(isMissing)
    ? [{ property: at, message: 'cannot contain null elements' }]
    : actions.flatMap((action, index) => checkAction(action, `${at}/${index}`, '/'));
}
