const MAX_TEXTS = 5; // LINE takes five messages at most

// A text of LINE has up to 5,000 characters. The end of the pattern keeps an emoji in one piece.
const PART = /[\s\S]{1,5000}(?![\uDC00-\uDFFF])/g;

export function splitText(text: string) {
  return (text.match(PART) ?? []).slice(0, MAX_TEXTS);
}
