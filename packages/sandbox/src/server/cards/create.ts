import { mkdir, writeFile } from 'node:fs/promises';
import { join, parse } from 'node:path';

import type { ResolvedConfig } from 'vite';

import { listFiles } from './load';

const print = (name: string, title: string) => `import type { FlexMessage } from 'kidoku';

export const ${name} = (): FlexMessage => ({
  type: 'flex',
  altText: '${title}',
  contents: {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'md',
      contents: [
        { type: 'text', text: '${title}', weight: 'bold', size: 'xl', wrap: true },
      ],
    },
  },
});
`;

// Writes a new file with a small card, such as cards/order.ts with orderCard.
export async function createCard(config: ResolvedConfig, wanted: string) {
  if (!/^[a-z][a-z\d]*(-[a-z\d]+)*$/i.test(wanted)) {
    throw new Error('Use only English letters, numbers and "-" in the name, such as order.');
  }

  const file = `${wanted}.ts`;
  const files = await listFiles(config);

  if (files.some((other) => parse(other).name.toLowerCase() === wanted.toLowerCase())) {
    throw new Error(`cards/${file} already exists.`);
  }

  const camel = wanted.replaceAll(/-(.)/g, (_, letter: string) => letter.toUpperCase());
  const name = /card$/i.test(camel) ? camel : `${camel}Card`;
  const words = wanted.replaceAll('-', ' ');
  const folder = join(config.root, 'cards');
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, file), print(name, words.charAt(0).toUpperCase() + words.slice(1)), {
    flag: 'wx',
  });

  return { file, name };
}
