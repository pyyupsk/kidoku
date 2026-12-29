import { expect, it } from 'vitest';

import { type Manager, writeFor } from '#utils/manager.ts';

it.each<[Manager, string, string]>([
  ['bun', 'bun add --dev a', 'bun add --dev a'],
  ['npm', 'bun create kidoku my-bot', 'npm create kidoku my-bot'],
  ['npm', 'bun add a', 'npm install a'],
  ['npm', 'bun add --dev a', 'npm install --save-dev a'],
  ['npm', 'bun run deploy --mode fast', 'npm run deploy -- --mode fast'],
  ['pnpm', 'bun add --dev a', 'pnpm add --save-dev a'],
  ['pnpm', 'bun run deploy --mode fast', 'pnpm run deploy --mode fast'],
  ['yarn', 'cd a\nbun install', 'cd a\nyarn install'],
])('writes for %s: %s', (manager, commands, expected) => {
  expect(writeFor(manager, commands)).toBe(expected);
});
