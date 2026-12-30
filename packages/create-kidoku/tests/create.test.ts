import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, expect, it } from 'vitest';

const home = path.resolve(import.meta.dirname, '..');
const { version } = JSON.parse(readFileSync(path.join(home, 'package.json'), 'utf8'));
const folder = mkdtempSync(path.join(tmpdir(), 'create-kidoku-'));

// Runs the packed files, because npm leaves some files out of a package.
beforeAll(() => {
  execFileSync('npm', ['pack', home, '--pack-destination', folder], { stdio: 'ignore' });
  execFileSync('tar', ['-xzf', `create-kidoku-${version}.tgz`], { cwd: folder });
  symlinkSync(path.join(home, 'node_modules'), path.join(folder, 'node_modules'));
});

afterAll(() => {
  rmSync(folder, { recursive: true });
});

function createWith(manager: string, ...args: string[]) {
  return spawnSync('node', [path.join(folder, 'package/create.js'), ...args], {
    cwd: folder,
    encoding: 'utf8',
    env: { ...process.env, npm_config_user_agent: `${manager}/1.0.0` },
  });
}

const create = (...args: string[]) => createWith('bun', ...args);

it('creates a bot that is ready to deploy', { timeout: 60_000 }, () => {
  const { status, stdout } = create('shop-bot');
  const bot = path.join(folder, 'shop-bot');
  const read = (name: string) => readFileSync(path.join(bot, name), 'utf8');

  expect(status).toBe(0);
  expect(stdout).toContain('bun run dev');
  expect(stdout).toContain('bun run deploy');
  expect(readdirSync(bot).toSorted()).toEqual([
    '.dev.vars',
    '.gitignore',
    'cards',
    'cloudflare.config.ts',
    'package.json',
    'src',
    'tsconfig.json',
    'vite.config.ts',
  ]);
  expect(JSON.parse(read('package.json'))).toMatchObject({
    name: 'shop-bot',
    dependencies: { kidoku: `^${version}` },
    devDependencies: { '@kidoku/sandbox': `^${version}` },
  });
  expect(read('cloudflare.config.ts')).toContain("name: 'shop-bot'");
  expect(read('.gitignore')).toContain('.dev.vars');

  symlinkSync(path.join(home, 'template/node_modules'), path.join(bot, 'node_modules'));

  for (const script of [['typecheck'], ['deploy', '--dry-run']]) {
    const run = spawnSync('bun', ['run', ...script], { cwd: bot, encoding: 'utf8' });
    expect(run.status, run.stdout + run.stderr).toBe(0);
  }
});

it.each([
  { name: 'no name', args: [], message: 'create-kidoku my-bot' },
  { name: 'a name that Cloudflare refuses', args: ['My Bot'], message: 'for example: my-bot' },
  { name: 'a folder with files', args: ['package'], message: 'not empty' },
])('stops at $name', ({ args, message }) => {
  const { status, stderr } = create(...args);

  expect(status).toBe(1);
  expect(stderr).toContain(message);
});

it('lets pnpm run the install script of workerd, because pnpm stops without it', () => {
  const { status, stdout } = createWith('pnpm', 'pnpm-bot');

  expect(status).toBe(0);
  expect(stdout).toContain('pnpm install');
  expect(readFileSync(path.join(folder, 'pnpm-bot/pnpm-workspace.yaml'), 'utf8')).toBe(
    'allowBuilds:\n  workerd: true\n',
  );
});

it('starts with the bot that the README shows', () => {
  const readme = readFileSync(path.join(home, '../kidoku/README.md'), 'utf8');

  expect(readme).toContain(readFileSync(path.join(home, 'template/src/index.ts'), 'utf8'));
});
