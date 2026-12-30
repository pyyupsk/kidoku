/** Splits a text at its backticks. The words between two of them are code. */
export const splitCode = (text: string) =>
  text.split('`').map((part, index) => ({ part, isCode: index % 2 === 1 }));
