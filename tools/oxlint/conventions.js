const DIRECTIVE = /^\s*(oxlint-disable|eslint-disable|@ts-|biome-ignore)/;

const singleLineComment = {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Keep source comments to one short single-line comment.',
    },
    schema: [
      { type: 'object', properties: { jsdoc: { type: 'boolean' } }, additionalProperties: false },
    ],
    messages: {
      block: 'Use one short // comment instead of a block comment.',
      multiLine: 'Keep comments to one short line explaining a constraint or non-obvious reason.',
    },
  },
  create(context) {
    return {
      Program() {
        const allowJsdoc = context.options[0]?.jsdoc ?? false;
        const comments = context.sourceCode.getAllComments();
        const lines = context.sourceCode.lines;
        let previousLine = null;

        for (const comment of comments) {
          if (comment.type === 'Block') {
            if (!(allowJsdoc && comment.value.startsWith('*'))) {
              context.report({ loc: comment.loc, messageId: 'block' });
            }

            previousLine = null;
            continue;
          }

          if (DIRECTIVE.test(comment.value)) {
            continue;
          }

          const lineText = lines[comment.loc.start.line - 1] ?? '';
          const standalone = lineText.slice(0, comment.loc.start.column).trim() === '';

          if (!standalone) {
            previousLine = null;
            continue;
          }

          if (previousLine !== null && comment.loc.start.line === previousLine + 1) {
            context.report({ loc: comment.loc, messageId: 'multiLine' });
          }

          previousLine = comment.loc.end.line;
        }
      },
    };
  },
};

const noProcessEnv = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Use Worker Env bindings (c.env) instead of process.env.',
    },
    schema: [],
    messages: {
      forbidden: 'Read Worker bindings from c.env (Env) instead of process.env.',
    },
  },
  create(context) {
    return {
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          node.object.name === 'process' &&
          !node.computed &&
          node.property.type === 'Identifier' &&
          node.property.name === 'env'
        ) {
          context.report({ node, messageId: 'forbidden' });
        }
      },
    };
  },
};

export default {
  meta: { name: 'conventions' },
  rules: {
    'single-line-comment': singleLineComment,
    'no-process-env': noProcessEnv,
  },
};
