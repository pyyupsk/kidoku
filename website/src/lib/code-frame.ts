import type { ShikiConfig } from 'astro';

type Transformer = NonNullable<ShikiConfig['transformers']>[number];

/** Puts each code block of the docs in a box with its file name and a button to copy it. */
export const codeFrame: Transformer = {
  name: 'code-frame',
  root(root) {
    const title = /title="([^"]+)"/.exec(this.options.meta?.['__raw'] ?? '')?.[1];
    const name = title ?? (this.options.lang === 'sh' ? 'Terminal' : 'Code');
    const button = {
      type: 'element' as const,
      tagName: 'button',
      properties: { type: 'button', 'data-copy': this.source, 'aria-label': `Copy: ${name}` },
      children: [],
    };

    root.children = [
      {
        type: 'element',
        tagName: 'div',
        properties: { class: 'code-frame' },
        children: [
          {
            type: 'element',
            tagName: 'div',
            properties: { class: 'code-bar' },
            children: [
              {
                type: 'element',
                tagName: 'span',
                properties: {},
                children: [{ type: 'text', value: name }],
              },
              button,
              {
                type: 'element',
                tagName: 'output',
                properties: { class: 'sr-only' },
                children: [],
              },
            ],
          },
          ...root.children.filter((node) => node.type === 'element'),
        ],
      },
    ];
  },
  pre(node) {
    this.addClassToHast(node, 'code-lines');
  },
};
