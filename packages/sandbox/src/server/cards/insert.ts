import type { Comment } from './source';

export type Span = { start: number; end: number };

export const replace = (source: string, { start, end }: Span, text: string) =>
  source.slice(0, start) + text + source.slice(end);

// The new line before the item with its indent, or a space when the item shares its line.
export const readIndent = (source: string, { start }: Span) =>
  /\r?\n[ \t]*$/.exec(source.slice(0, start))?.[0] ?? ' ';

// The end of the item with its comma. A comma in a comment does not count.
export function findComma(source: string, end: number, comments: Comment[]) {
  let at = end;

  while (/\s/.test(source.charAt(at)) || comments.some(({ start }) => start === at)) {
    at = comments.find(({ start }) => start === at)?.end ?? at + 1;
  }

  return source[at] === ',' ? at + 1 : undefined;
}

// Puts a new item after another one, in the style of the list.
export function insertAfter(source: string, item: Span, text: string, comments: Comment[]) {
  const comma = findComma(source, item.end, comments);
  const indent = readIndent(source, item);
  let end = comma ?? item.end;

  // A comment at the end of the line stays with the item before it.
  if (indent !== ' ') {
    const space = /^[ \t]*/.exec(source.slice(end))?.[0].length ?? 0;
    end = comments.find(({ start }) => start === end + space)?.end ?? end;
  }

  const between = source.slice(item.end, end);

  return replace(
    source,
    { start: item.end, end },
    comma ? `${between}${indent}${text},` : `,${between}${indent}${text}`,
  );
}
