#!/usr/bin/env node
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { styleText } from 'node:util';

import { cancel, intro, isCancel, log, note, outro, text } from '@clack/prompts';

/**
 * @param {string} file
 * @param {(text: string) => string} edit
 */
function rewrite(file, edit) {
  writeFileSync(file, edit(readFileSync(file, 'utf8')));
}

/** @param {string} target */
function findProblem(target) {
  const folder = path.resolve(target);
  const name = path.basename(folder);

  if (!target) {
    return 'Give your bot a name, for example: create-kidoku my-bot';
  }

  // Cloudflare puts the name in the address of the Worker.
  if (!/^[a-z\d]([a-z\d-]{0,61}[a-z\d])?$/.test(name)) {
    return `"${name}" cannot be the name of a Worker. Use a-z, 0-9 and dashes, for example: my-bot`;
  }

  if (existsSync(folder) && readdirSync(folder).length > 0) {
    return `${folder} is not empty. Choose another name.`;
  }

  return undefined;
}

async function askName() {
  const answer = await text({
    message: 'What is the name of your bot?',
    placeholder: 'my-bot',
    defaultValue: 'my-bot',
    validate: (value) => findProblem(value || 'my-bot'),
  });

  if (isCancel(answer)) {
    cancel('Stopped. No files were created.');
    process.exit(1);
  }

  return answer;
}

intro(`${styleText(['bgGreen', 'black', 'bold'], ' 既読 kidoku ')} Never leave a customer on read`);

const canAsk = process.stdin.isTTY && process.stdout.isTTY;
const target = process.argv[2] ?? (canAsk ? await askName() : '');
const problem = findProblem(target);

if (problem) {
  cancel(problem, { output: process.stderr });
  process.exit(1);
}

const folder = path.resolve(target);
const name = path.basename(folder);
const { version } = JSON.parse(
  readFileSync(path.join(import.meta.dirname, 'package.json'), 'utf8'),
);

cpSync(path.join(import.meta.dirname, 'template'), folder, { recursive: true });

// npm leaves .gitignore out of a package, so the template has no dot files.
for (const file of ['gitignore', 'dev.vars']) {
  renameSync(path.join(folder, `_${file}`), path.join(folder, `.${file}`));
}

rewrite(path.join(folder, 'cloudflare.config.ts'), (content) => content.replace('my-bot', name));
rewrite(path.join(folder, 'package.json'), (content) =>
  content.replace('my-bot', name).replaceAll('workspace:*', `^${version}`),
);

const manager = process.env.npm_config_user_agent?.split('/')[0] ?? 'npm';

// pnpm stops the install until a person allows this script.
if (manager === 'pnpm') {
  writeFileSync(path.join(folder, 'pnpm-workspace.yaml'), 'allowBuilds:\n  workerd: true\n');
}

/** @param {string} command */
const run = (command) => `   ${styleText('cyan', command)}`;

/** @param {number} number @param {string} title */
const step = (number, title) => `${styleText('green', String(number))}  ${title}`;

log.success(`Created ${styleText('bold', name)}`);

note(
  [
    step(1, 'Install the packages'),
    run(`cd ${target}`),
    run(`${manager} install`),
    '',
    step(2, 'Chat with the bot in your browser, without a LINE account'),
    run(`${manager} run dev`),
    '   and open the URL after "Sandbox"',
    '',
    step(3, `Fill in ${styleText('bold', '.dev.vars')} with the secret and the access token from`),
    `   ${styleText('underline', 'https://developers.line.biz/console/')}`,
    '',
    step(4, 'Put the bot online'),
    run(`${manager} run login`),
    run(`${manager} run deploy`),
    '',
    step(5, 'In the LINE console, set the webhook URL to'),
    `   ${styleText('underline', 'https://<your-worker>/webhook')}`,
    '   and turn on "Use webhook" and "Webhook redelivery"',
  ].join('\n'),
  'Next steps',
  { format: (line) => line },
);

outro('Send "ping" to your bot, or "order tea" to see the card in cards/order.ts.');
