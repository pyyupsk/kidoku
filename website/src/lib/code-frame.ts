import type { ShikiConfig } from 'astro';

import { drawChat } from '#lib/chat.ts';
import { readSample } from '#lib/samples.ts';
import { drawTimeline } from '#lib/timeline.ts';
import { MANAGERS, writeFor } from '#utils/manager.ts';

type Transformer = NonNullable<ShikiConfig['transformers']>[number];
type Root = Parameters<NonNullable<Transformer['root']>>[0];
type Child = Extract<Root['children'][number], { type: 'element' | 'text' }>;

const create = (
  tagName: string,
  properties: Record<string, string>,
  children: Child[] = [],
): Child => ({ type: 'element', tagName, properties, children });

const createText = (value: string): Child => ({ type: 'text', value });

const createCopy = (code: string, name: string) => [
  create('button', { type: 'button', 'data-copy': code, 'aria-label': `Copy: ${name}` }),
  create('output', { class: 'sr-only' }),
];

// The search finds the code, but not its buttons and not each command four times.
const HIDDEN = { 'data-pagefind-ignore': '' };

// Astro writes the HTML as it is.
const DRAW: Record<string, (source: string) => string> = { chat: drawChat, timeline: drawTimeline };

const readElements = (root: Root) => root.children.filter((node) => node.type === 'element');

const lines: Transformer = {
  name: 'code-lines',
  pre(node) {
    this.addClassToHast(node, 'code-lines');
  },
};

type Names = ReturnType<typeof readSample>;

const isSameType = (a: Names[number], b: Names[number]) => a.type === b.type && a.docs === b.docs;

// Words between backticks are code.
const createDocs = (docs: string) =>
  create(
    'p',
    {},
    docs
      .split('`')
      .map((part, index) =>
        index % 2 ? create('code', {}, [createText(part)]) : createText(part),
      ),
  );

/** Puts each code block of the docs in a box with its file name and a button to copy it. */
export const codeFrame: Transformer = {
  ...lines,
  name: 'code-frame',
  preprocess(code, options) {
    const meta = options.meta?.['__raw'] ?? '';

    // A configuration file needs `cf` or Vite, which this program does not have.
    if (options.lang !== 'ts' || meta.includes('config.ts')) {
      return;
    }

    const names = readSample(code);
    const types = names.filter(
      (name, index) => names.findIndex((other) => isSameType(name, other)) === index,
    );

    Object.assign(this.meta, { types });
    options.decorations = names.map((name) => ({
      start: name.start,
      end: name.end,
      alwaysWrap: true,
      properties: {
        class: 'type-name',
        'data-hint': String(types.findIndex((type) => isSameType(name, type))),
      },
    }));
  },
  root(root) {
    const draw = DRAW[this.options.meta?.['__raw'] ?? ''];

    if (draw) {
      root.children = [{ type: 'raw', value: draw(this.source) } as never];

      return;
    }

    const title = /title="([^"]+)"/.exec(this.options.meta?.['__raw'] ?? '')?.[1];
    const isCommand = !title && this.options.lang === 'sh' && /^bun /m.test(this.source);

    if (!isCommand) {
      const name = title ?? (this.options.lang === 'sh' ? 'Terminal' : 'TypeScript');
      const bar = create('div', { class: 'code-bar', ...HIDDEN }, [
        create('span', {}, [createText(name)]),
        ...createCopy(this.source, name),
      ]);
      const { types = [] } = this.meta as { types?: Names };
      const hints = types.map(({ type, docs }) =>
        create('div', {}, [
          ...readElements(
            this.codeToHast(type, { ...this.options, decorations: [], transformers: [] }),
          ),
          ...(docs ? [createDocs(docs)] : []),
        ]),
      );
      root.children = [
        create('div', { class: 'code-frame' }, [
          bar,
          ...readElements(root),
          ...(hints.length > 0
            ? [create('script', { type: 'text/html', 'data-hints': '' }, hints)] // not text of the page
            : []),
        ]),
      ];

      return;
    }

    const picker = create(
      'div',
      { ...HIDDEN, class: 'manager-picker', role: 'group', 'aria-label': 'Package manager' },
      MANAGERS.map((manager) =>
        create('button', { type: 'button', 'data-pick': manager }, [createText(manager)]),
      ),
    );

    // Each manager has its own block, so the page can show one before any script runs.
    const blocks = MANAGERS.map((manager) => {
      const code = writeFor(manager, this.source);
      const block = this.codeToHast(code, { ...this.options, transformers: [lines] });

      return create('div', { 'data-manager': manager, ...(manager !== 'bun' && HIDDEN) }, [
        ...createCopy(code, `commands for ${manager}`),
        ...readElements(block),
      ]);
    });

    root.children = [create('div', { class: 'code-frame' }, [picker, ...blocks])];
  },
};
