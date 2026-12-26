import { fillPath, type Params } from '#utils/pattern';

/** A function that fills the names in `pattern` and returns the data for a button. */
export type Action<P extends string> = {
  readonly pattern: P;
  (...args: keyof Params<P> extends never ? [] : [params: Params<P>]): string;
};

/**
 * Names the data of a button once, for the button and for `.postback()`.
 * Values can contain `/` and `%`.
 *
 * @example
 * ```ts
 * const size = action('size/:size');
 *
 * new Bot<Env>()
 *   .text('order', choices('Which size?', { S: size({ size: 'S' }), M: size({ size: 'M' }) }))
 *   .postback(size, ({ params }) => `Size ${params.size}, got it.`);
 * ```
 */
export function action<const P extends string>(pattern: P): Action<P> {
  const fill = (params: Record<string, string> = {}) => fillPath(pattern, params);

  return Object.assign(fill, { pattern }) as Action<P>;
}
