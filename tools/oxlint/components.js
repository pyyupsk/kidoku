const ARBITRARY = /(^|[\s:])!?-?[a-z][a-z0-9-]*-\[[^\]]+\](?=[\s/]|$)/;

const isComponent = (node) => /^[A-Z]/.test(node?.id?.name ?? '');

const folderOf = (filename) => /\/components\/(.*)$/.exec(filename.replaceAll('\\', '/'))?.[1];

const oneComponent = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Keep one component in a file, inside a folder of its category.' },
    schema: [],
    messages: {
      folder: 'Put this file in components/<category>/.',
      second: 'Move {{name}} to its own file. Only components/ui/ can hold more than one.',
    },
  },
  create(context) {
    return {
      Program(node) {
        const place = folderOf(context.filename);

        if (place === undefined) {
          return;
        }

        if (!place.includes('/')) {
          context.report({ node, messageId: 'folder' });
        }

        if (place.startsWith('ui/')) {
          return;
        }

        const components = node.body
          .map((statement) => statement.declaration ?? statement)
          .filter((item) => item.type === 'FunctionDeclaration' && isComponent(item));

        for (const extra of components.slice(1)) {
          context.report({ node: extra, messageId: 'second', data: { name: extra.id.name } });
        }
      },
    };
  },
};

const isVariable = (property) =>
  property.type === 'Property' &&
  property.key.type === 'Literal' &&
  String(property.key.value).startsWith('--');

const inlineStyle = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Allow a style only for CSS variables that a class reads.' },
    schema: [],
    messages: { style: 'Use a class. A style can only set CSS variables, such as --top.' },
  },
  create(context) {
    return {
      JSXAttribute(node) {
        const value = node.value?.expression;

        if (
          node.name.name === 'style' &&
          // This cannot see into a variable, such as style={frame}.
          (!value || (value.type === 'ObjectExpression' && !value.properties.every(isVariable)))
        ) {
          context.report({ node, messageId: 'style' });
        }
      },
    };
  },
};

const className = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Write whole class names, join them with cn() and use the theme.' },
    schema: [],
    messages: {
      join: 'Join classes with cn().',
      arbitrary: 'Use the scale or a token of @theme instead of "{{name}}".',
    },
  },
  create(context) {
    const readText = (node, text) => {
      const found = ARBITRARY.exec(text);

      if (found) {
        context.report({ node, messageId: 'arbitrary', data: { name: found[0].trim() } });
      }
    };

    return {
      JSXAttribute(node) {
        const value = node.value?.expression;

        if (node.name.name !== 'class' || !node.value) {
          return;
        }

        if (
          ['TemplateLiteral', 'ConditionalExpression', 'LogicalExpression'].includes(value?.type)
        ) {
          context.report({ node, messageId: 'join' });
        } else if (node.value.type === 'Literal') {
          readText(node, String(node.value.value));
        }
      },
      CallExpression(node) {
        if (node.callee.name !== 'cn') {
          return;
        }

        for (const argument of node.arguments) {
          if (argument.type === 'TemplateLiteral') {
            context.report({ node: argument, messageId: 'join' });
          } else if (argument.type === 'Literal') {
            readText(argument, String(argument.value));
          }
        }
      },
    };
  },
};

export default {
  meta: { name: 'components' },
  rules: { 'one-component': oneComponent, 'inline-style': inlineStyle, 'class-name': className },
};
