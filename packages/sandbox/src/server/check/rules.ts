export type Detail = { message: string; property?: string };
export type Rule = (value: unknown) => string | undefined;
export type Rules = Record<string, Rule>;
export type Fields = Record<string, unknown>;

const segmenter = new Intl.Segmenter();

export const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null;
export const isMissing = (value: unknown) => value === undefined || value === null;

// LINE also takes a number where it wants a text.
export function read(value: unknown) {
  if (typeof value === 'string') {
    return value;
  }

  return isMissing(value) ? '' : JSON.stringify(value);
}

// LINE counts what a reader sees as one character in some texts, and UTF-16 units in others.
export const isLonger = (value: unknown, most: number) =>
  [...segmenter.segment(read(value))].length > most;

export const optional =
  (rule: Rule): Rule =>
  (value) =>
    isMissing(value) ? undefined : rule(value);

// These rules are for the parts of a template and for the buttons.
export const present: Rule = (value) =>
  isMissing(value) || value === '' ? 'must be specified' : undefined;

export const words =
  (most: number): Rule =>
  (value) =>
    isLonger(value, most) ? `must not be longer than ${most} characters` : undefined;

export const needed =
  (most: number): Rule =>
  (value) =>
    present(value) ?? words(most)(value);

export const line =
  (most: number): Rule =>
  (value) =>
    value === '' ? 'must be non-empty text' : needed(most)(value);

export const list =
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

export const picture: Rule = (value) =>
  line(2000)(value) ?? (read(value).startsWith('https://') ? undefined : 'invalid uri scheme');

export const oneOf =
  (...values: string[]): Rule =>
  (value) =>
    values.includes(read(value)) ? undefined : 'Invalid JSON structure';

export function checkFields(fields: Fields, rules: Rules, at: string): Detail[] {
  return Object.entries(rules).flatMap(([name, rule]) => {
    const message = rule(fields[name]);

    return message ? [{ property: `${at}${name}`, message }] : [];
  });
}
