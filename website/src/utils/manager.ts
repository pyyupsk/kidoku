export const MANAGERS = ['bun', 'npm', 'pnpm', 'yarn'] as const;

export type Manager = (typeof MANAGERS)[number];

const ADD_DEV = {
  npm: 'npm install --save-dev',
  pnpm: 'pnpm add --save-dev',
  yarn: 'yarn add --dev',
};

function translate(line: string, manager: Exclude<Manager, 'bun'>) {
  const own = line
    .replace(/^bun add --dev(?= )/, ADD_DEV[manager])
    .replace(/^bun add(?= )/, manager === 'npm' ? 'npm install' : `${manager} add`)
    .replace(/^bun(?= )/, manager);

  // npm keeps an option for itself unless `--` comes before it.
  return manager === 'npm' ? own.replace(/^(npm run \S+) (?=--)/, '$1 -- ') : own;
}

/** Writes the commands of the docs, which are for Bun, for another package manager. */
export const writeFor = (manager: Manager, commands: string) =>
  manager === 'bun'
    ? commands
    : commands
        .split('\n')
        .map((line) => translate(line, manager))
        .join('\n');
