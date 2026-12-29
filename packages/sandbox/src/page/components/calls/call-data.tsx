import { findWrong, readBody } from '#page/utils/json-lines';
import type { Call } from '#shared/call';

import { JsonView } from './json-view';

export function CallData({ call }: Readonly<{ call: Call }>) {
  const { path, request, response } = call;
  const sent = request === undefined ? [] : readBody(request);

  return (
    <div class="@container ps-6.5 pt-1 pb-3">
      <p class="mb-1.5 font-mono text-xs wrap-anywhere text-muted">{path}</p>
      <div class="grid overflow-hidden rounded-lg bg-soft @xl:auto-cols-fr @xl:grid-flow-col">
        {sent.length > 0 && (
          <JsonView title="Sent" lines={sent} wrong={findWrong(sent, response)} />
        )}
        {response !== undefined && response !== '' && (
          <JsonView title="Answered" lines={readBody(response)} />
        )}
      </div>
    </div>
  );
}
