import path from 'node:path';

const KEBAB_SINGLE_DASH = /^[a-z0-9]+(-[a-z0-9]+)?(\.[a-z0-9]+)+$/;

const singleDashFilename = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Require lowercase kebab-case filenames with at most one dash.',
    },
    schema: [],
    messages: {
      multiDash: 'Filename "{{name}}" has {{count}} dashes; at most one is allowed.',
      notKebab: 'Filename "{{name}}" must use lowercase kebab-case with at most one dash.',
    },
  },
  create(context) {
    return {
      Program(node) {
        const name = path.basename(context.filename);
        const count = (name.match(/-/g) ?? []).length;

        if (count > 1) {
          context.report({
            node,
            messageId: 'multiDash',
            data: { name, count: String(count) },
          });

          return;
        }

        // Astro names a page with a parameter `[page].astro` or `[...page].astro`.
        if (!KEBAB_SINGLE_DASH.test(name.replace(/^\[(?:\.{3})?([^\]]+)\]/, '$1'))) {
          context.report({
            node,
            messageId: 'notKebab',
            data: { name },
          });
        }
      },
    };
  },
};

export default {
  meta: { name: 'filename' },
  rules: { 'single-dash': singleDashFilename },
};
