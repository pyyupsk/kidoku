// Joins class names. A shared component takes only layout classes, so no two of them conflict.
export const cn = (...classes: (string | false | undefined)[]) => classes.filter(Boolean).join(' ');
