import { BotFace } from '#components/ui/bot-face';
import { readPreview } from '#page/utils/call-text';
import { cn } from '#page/utils/cn';
import { nameChat, type State } from '#page/utils/state';
import { readTurn, type Turn } from '#page/utils/turns';
import { type Call, isWebhook } from '#shared/call';

import { CallItem } from './call-item';

const formatTime = (time: number) => (time < 1000 ? `${time} ms` : `${(time / 1000).toFixed(1)} s`);

function readStatus(turn: Turn) {
  const result = readTurn(turn);

  switch (result.state) {
    case 'answered':
      return `Answered in ${formatTime(result.after)}`;
    case 'failed':
      return 'Not answered';
    case 'silent':
      return 'No answer';
  }
}

function readTitle(first: Call) {
  if (!isWebhook(first)) {
    return 'Before the first message';
  }

  return first.kind === 'follow' ? 'New friend' : readPreview(first) || 'A message';
}

export function TurnItem({ turn, state }: Readonly<{ turn: Turn; state: State }>) {
  const [first] = turn;
  const hasWebhook = isWebhook(first);
  const result = readTurn(turn).state;
  const from =
    hasWebhook && first.chat && first.chat !== state.customer ? nameChat(state, first.chat) : '';

  return (
    <li class="group/turn arrive relative flex gap-3.5 pb-4">
      <span
        class="absolute start-3.5 top-9 bottom-1 w-0.5 bg-line group-last/turn:hidden"
        aria-hidden="true"
      />
      <BotFace isWaiting={hasWebhook && result !== 'answered'} />
      <div class="min-w-0 flex-1">
        <h3 class="flex min-h-7.5 items-center gap-2.5">
          <span class="truncate text-base font-semibold">{readTitle(first)}</span>
          {hasWebhook && (
            <span
              class={cn(
                'shrink-0 text-note',
                result === 'failed' ? 'font-semibold text-error' : 'text-muted',
              )}
            >
              {[from, readStatus(turn)].filter(Boolean).join(' · ')}
            </span>
          )}
        </h3>
        <ol>
          {turn.map((call) => (
            <CallItem key={call.id} call={call} state={state} />
          ))}
        </ol>
      </div>
    </li>
  );
}
