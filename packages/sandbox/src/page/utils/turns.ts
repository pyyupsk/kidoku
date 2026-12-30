import { type Call, isFailed, isWebhook } from '#shared/call';

export type Turn = [first: Call, ...rest: Call[]];

type Sent = { replyToken?: string; events?: { replyToken?: string }[] };

function readToken({ request }: Call) {
  const { replyToken, events } = (request ?? {}) as Sent;

  return replyToken ?? events?.[0]?.replyToken;
}

// shortcut: only a reply names its webhook, so any other call goes to the last one before it.
export function groupCalls(calls: Call[]) {
  const turns: Turn[] = [];
  const byToken = new Map<string, Turn>();

  for (const call of calls) {
    const token = readToken(call);
    const known = token === undefined ? undefined : byToken.get(token);
    const turn = known ?? (isWebhook(call) ? undefined : turns.at(-1));

    if (turn) {
      turn.push(call);
    } else {
      const added: Turn = [call];
      turns.push(added);

      if (token !== undefined) {
        byToken.set(token, added);
      }
    }
  }

  return turns;
}

export function readTurn(turn: Turn) {
  const [first] = turn;
  const own = turn.filter(
    ({ kind, chat }) => kind === 'reply' || (kind === 'push' && chat === first.chat),
  );
  const answer = own.find(({ arrived }) => arrived);

  if (answer) {
    return { state: 'answered', after: answer.time - first.time } as const;
  }

  return { state: isFailed(first) || own.some(isFailed) ? 'failed' : 'silent' } as const;
}

export const isUnresolved = (turn: Turn) =>
  turn.some(isFailed) && readTurn(turn).state !== 'answered';
