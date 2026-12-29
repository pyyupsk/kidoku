import { findWrong, type JsonLine, readBody } from '#page/json-lines';
import { cn } from '#page/utils/cn';
import type { Call } from '#shared/call';

type Props = { title: string; lines: JsonLine[]; wrong?: Set<string> };

function Json({ title, lines, wrong }: Readonly<Props>) {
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

export function CallData({ call }: Readonly<{ call: Call }>) {
  const { path, request, response } = call;
  const sent = request === undefined ? [] : readBody(request);

  return (
    <div class="@container ps-6.5 pt-1 pb-3">
      <p class="mb-1.5 font-mono text-xs wrap-anywhere text-muted">{path}</p>
      <div class="grid overflow-hidden rounded-lg bg-soft @xl:auto-cols-fr @xl:grid-flow-col">
        {sent.length > 0 && <Json title="Sent" lines={sent} wrong={findWrong(sent, response)} />}
        {response !== undefined && response !== '' && (
          <Json title="Answered" lines={readBody(response)} />
        )}
      </div>
    </div>
  );
}
