type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

type Letter =
  | ('a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm')
  | ('n' | 'o' | 'p' | 'q' | 'r' | 's' | 't' | 'u' | 'v' | 'w' | 'x' | 'y' | 'z' | '_');

type Word<S extends string> = S extends `${infer Char}${infer Rest}`
  ? Lowercase<Char> extends Letter | Digit
    ? `${Char}${Word<Rest>}`
    : ''
  : '';

type Names<P extends string> = P extends `${string}:${infer Rest}`
  ? (Rest extends `${Digit}${string}` ? never : Exclude<Word<Rest>, ''>) | Names<Rest>
  : never;

export type Params<P extends string> = Record<Names<P>, string>;

const NAME = /:([a-z_]\w*)/i;

function compile(pattern: string, value: string, flags: string) {
  const source = pattern
    .split(NAME)
    .map((part, index) => (index % 2 ? value.replace('?<>', `?<${part}>`) : RegExp.escape(part)))
    .join('');

  return new RegExp(`^${source}$`, flags);
}

export type Matcher = (input: string) => Record<string, string> | null;

export const matchAll: Matcher = () => ({});

export function matchText(pattern: string | RegExp): Matcher {
  const regex =
    typeof pattern === 'string' ? compile(pattern, String.raw`\s*(?<>\S.*?)`, 'is') : pattern;

  return (text) => {
    const match = new RegExp(regex).exec(text.trim()); // a copy, because a "g" regex remembers its place

    return match && { ...match.groups };
  };
}

function decode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function fillPath(pattern: string, params: Record<string, string>) {
  return pattern
    .split(NAME)
    .map((part, index) =>
      index % 2 ? (params[part] ?? '').replaceAll('%', '%25').replaceAll('/', '%2F') : part,
    )
    .join('');
}

export function matchPath(pattern: string): Matcher {
  const regex = compile(pattern, '(?<>[^/]+)', '');

  return (path) => {
    const match = regex.exec(path);

    return (
      match &&
      Object.fromEntries(
        Object.entries(match.groups ?? {}).map(([name, value]) => [name, decode(value)]),
      )
    );
  };
}
