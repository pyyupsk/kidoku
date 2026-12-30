// kidoku waits 10 seconds for LINE.
export const SLOW_SECONDS = 12;

export const PROBLEMS = {
  none: { name: 'No problem', hint: '' },
  down: { name: 'LINE is down', hint: 'Each call to LINE fails with 500.' },
  slow: {
    name: 'LINE is slow',
    hint: `LINE takes a message at once, but it answers after ${SLOW_SECONDS} seconds.`,
  },
  quota: {
    name: 'No push left',
    hint: 'Each push fails with 429. A reply still works.',
  },
  twice: { name: 'Webhooks twice', hint: 'Your bot gets each webhook two times.' },
};

export type Problem = keyof typeof PROBLEMS;

export const isProblem = (value: string): value is Problem => Object.hasOwn(PROBLEMS, value);
