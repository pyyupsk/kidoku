import { readTypes } from '#lib/types.ts';

// What a short sample leaves out, because the page or the project already has it.
const PROJECT = `declare global { interface Env { STAFF_GROUP: string; AI: any; ANTHROPIC_API_KEY: string } }
declare function createOrder(env: Env, item: string, id: string): Promise<number>;
declare function sendReceipt(env: Env, id: number): Promise<void>;
declare function saveItem(item: string): Promise<void>;
declare function orderShirt(
  env: Env,
  order: { customer: string; size: string; key: string },
): Promise<string>;
declare function payBack(
  env: Env,
  refund: { customer: string; amount: number; key: string },
): Promise<string>;`;

const GIVEN = {
  bot: 'const bot = new Bot<Env>();',
  size: "const size = action('size/:size');",
  createModel: "declare const createModel: (env: Env) => import('ai').LanguageModel;",
  createAgent: "declare const createAgent: (env: Env) => import('ai').ToolLoopAgent;",
  orderCard: 'const orderCard = ({ item }: { item: string }) => buttons(item, { S: "size/S" });',
};

const CARD = /import \{ orderCard \} from .+\n/; // the file is in the project, not here

const LONGEST = 180; // a longer type says nothing at a glance

/** A configuration file needs `cf` or Vite, which this program does not have. */
export const isSample = (meta: string) => !meta.includes('config.ts');

/** Finds the type of each name in a sample of the docs, which can leave out parts of the project. */
export function readSample(code: string) {
  const [card = ''] = CARD.exec(code) ?? [];
  const sample = code.replace(CARD, '');
  const given = Object.entries(GIVEN)
    .filter(([name]) => !sample.includes(`const ${name} =`))
    .map(([, line]) => line);
  const own = /import \{ ([^}]+) \} from 'kidoku'/.exec(sample)?.[1]?.split(', ') ?? [];
  const names = ['action', 'Bot', 'buttons', 'choices', 'image'].filter(
    (name) => !own.includes(name),
  );
  const start = code.trimStart().startsWith('.') ? 'bot' : ''; // some samples show only new routes
  const lines = [`import { ${names.join(', ')} } from 'kidoku';`, PROJECT, ...given, start];
  const from = code.indexOf(card);
  const move = (at: number) => (at < from ? at : at + card.length);

  return readTypes([...lines, '// ---cut---', sample].join('\n'))
    .names.filter(({ type }) => type.length <= LONGEST)
    .map(({ start: first, end, type, docs }) => ({
      start: move(first),
      end: move(end),
      type,
      docs,
    }));
}
