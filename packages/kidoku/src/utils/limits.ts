// LINE counts what a reader sees as one character, so a Thai letter with its marks is one.
const segmenter = new Intl.Segmenter();

// Throws when LINE refuses `text`, because it has more than `most` characters.
export function checkLength(text: string, most: number, name: string): void {
  if ([...segmenter.segment(text)].length > most) {
    throw new RangeError(`kidoku: LINE takes ${most} characters at most in ${name}: "${text}"`);
  }
}

export function checkButtons(links: Record<string, string>, most: number) {
  const labels = Object.keys(links);

  if (labels.length === 0 || labels.length > most) {
    throw new RangeError(`kidoku: LINE takes 1 to ${most} buttons here, not ${labels.length}.`);
  }

  for (const label of labels) {
    checkLength(label, 20, 'a label');
  }
}

export function checkLink(url: string) {
  if (!/^[!#-;=?-[\]_a-z~]+$/.test(url)) {
    throw new TypeError(`kidoku: LINE refuses this link. Use encodeURI() on it: "${url}"`);
  }
}

// TypeScript counts these on their own. Old versions also see an emoji as two characters.
type Mark =
  | ('ั' | 'ำ' | 'ิ' | 'ี' | 'ึ' | 'ื' | 'ุ' | 'ู' | 'ฺ' | '็' | '่' | '้' | '๊' | '๋' | '์' | 'ํ' | '๎')
  | ('\u200D' | '\uFE0F' | '\uD83C' | '\uD83D' | '\uD83E');

// A part that only the running code knows counts as nothing.
type IsLonger<
  S extends string,
  Most extends number,
  Seen extends 0[] = [],
> = S extends `${infer First}${infer Rest}`
  ? string extends First
    ? IsLonger<Rest, Most, Seen>
    : First extends Mark
      ? IsLonger<Rest, Most, Seen>
      : Seen['length'] extends Most
        ? true
        : IsLonger<Rest, Most, [...Seen, 0]>
  : false;

type ToUnion<T> = (T extends T ? (_: () => T) => void : never) extends (_: infer U) => void
  ? U
  : never;

type HasMore<Keys, Most extends number, Seen extends 0[] = []> = [Keys] extends [never]
  ? false
  : Seen['length'] extends Most
    ? true
    : ToUnion<Keys> extends () => infer Last
      ? HasMore<Exclude<Keys, Last>, Most, [...Seen, 0]>
      : false;

// The text, or the error that TypeScript shows.
export type Short<T extends string, Most extends number> =
  IsLonger<T, Most> extends true ? `LINE takes ${Most} characters at most` : T;

// The buttons, or the error that TypeScript shows.
export type Buttons<L, Most extends number> = string extends keyof L
  ? L
  : [keyof L] extends [never]
    ? 'LINE needs a button'
    : HasMore<keyof L, Most> extends true
      ? `LINE takes ${Most} buttons at most`
      : {
          [K in keyof L]: K extends string ? (Short<K, 20> extends K ? L[K] : Short<K, 20>) : L[K];
        };

// The URL, or the error that TypeScript shows.
export type Https<T extends string> = T extends `https://${string}`
  ? T
  : T extends `${infer First}${string}`
    ? string extends First
      ? T
      : 'LINE needs a URL that starts with https://'
    : string extends T
      ? T
      : 'LINE needs a URL that starts with https://';
