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

export function createMatcher(pattern: string) {
  // Splitting on a group puts every name at an odd index.
  const source = pattern
    .split(/:([a-z_]\w*)/i)
    .map((part, index) => (index % 2 ? String.raw`\s*(?<${part}>\S.*?)` : RegExp.escape(part)))
    .join('');
  const regex = new RegExp(`^${source}$`, 'is');

  return (text: string): Record<string, string> | null => {
    const match = regex.exec(text.trim());

    return match && { ...match.groups };
  };
}
