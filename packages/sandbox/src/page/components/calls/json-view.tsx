import { cn } from '#page/utils/cn';
import type { JsonLine } from '#page/utils/json-lines';

type Props = { title: string; lines: JsonLine[]; wrong?: Set<string> };

export function JsonView({ title, lines, wrong }: Readonly<Props>) {
  return (
    <section class="min-w-0 border-line not-first:border-t @xl:not-first:border-s @xl:not-first:border-t-0">
      <h4 class="px-3.5 pt-2.5 text-xs font-medium text-muted">{title}</h4>
      <pre class="max-h-80 overflow-auto overscroll-x-contain pt-1 pb-3 font-mono text-xs/relaxed -outline-offset-2">
        <code class="block w-max min-w-full">
          {lines.map(({ path, indent, name, value, isText }, index) => {
            const Line = path && wrong?.has(path) ? 'mark' : 'span';

            return (
              <Line key={index} class="block px-3.5">
                {indent}
                {name !== undefined && (
                  <>
                    <span class="text-key">{JSON.stringify(name)}</span>
                    {': '}
                  </>
                )}
                <span class={cn(isText && 'text-good')}>{value}</span>
              </Line>
            );
          })}
        </code>
      </pre>
    </section>
  );
}
