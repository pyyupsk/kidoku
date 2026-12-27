import type { Context } from 'kidoku';

export type TextContext<B> = Pick<Context<B>, 'env' | 'chat' | 'pushNow' | 'step'> & {
  event: Extract<Context<B>['event'], { message: { type: 'text' } }>;
};

export type HandoffContext<B> = Pick<Context<B>, 'env' | 'event' | 'chat' | 'pushNow'>;
