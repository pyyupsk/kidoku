// The website shows a sample bot with the same waits.

// LINE promises that a reply token works for one minute.
export const TOKEN_LIFE = 60_000;

export const ANSWER_TIME = 10_000; // how long LINE can take

export const MAX_TRIES = 17; // about 18 hours

export const waitAfter = (tries: number) => 1000 * 2 ** (tries - 1);
