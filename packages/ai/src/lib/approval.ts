import type { ModelMessage } from 'ai';
import type { Plugin } from 'kidoku';
import { type Box, createBody, createCard } from 'kidoku/card';

import { splitText } from '#utils/split';

export type Reply = Exclude<Awaited<ReturnType<Plugin['onEvent']>>, null>;

export type Request = { id: string; tool: string; input: unknown };

const SCOPE = 'kidoku-ai';

// The tool calls that wait for a person.
export function findRequests(messages: ModelMessage[]): Request[] {
  const parts = messages.flatMap((message) =>
    message.role === 'assistant' && typeof message.content !== 'string' ? message.content : [],
  );

  return parts.flatMap((part) => {
    if (part.type !== 'tool-approval-request' || part.isAutomatic) {
      return [];
    }

    const call = parts.find(
      (other) => other.type === 'tool-call' && other.toolCallId === part.toolCallId,
    );

    return call?.type === 'tool-call'
      ? [{ id: part.approvalId, tool: call.toolName, input: call.input }]
      : [];
  });
}

// The input does not count, because a model can ask for the same work with another amount.
export function asksAgain(messages: ModelMessage[], requests: Request[]) {
  const denied = new Set(
    messages
      .flatMap((message) => (message.role === 'tool' ? message.content : []))
      .flatMap((part) =>
        part.type === 'tool-approval-response' && !part.approved ? [part.approvalId] : [],
      ),
  );
  const tools = new Set(
    findRequests(messages)
      .filter(({ id }) => denied.has(id))
      .map(({ tool }) => tool),
  );

  return requests.some(({ tool }) => tools.has(tool));
}

const MAX_CARD_SIZE = 25_000; // LINE takes 30 KB

export type Describe = (request: {
  tool: string;
  input: unknown;
  chat: string;
  name: string;
  text: string;
}) => { title: string; rows: Record<string, string> } | Box;

// All of the input, because a person must see what they allow.
export const describe: Describe = ({ tool, input }) => {
  const entries =
    typeof input === 'object' && input !== null ? Object.entries(input) : [['input', input]];

  return {
    title: tool,
    rows: Object.fromEntries(
      entries.map(([name, value]) => [
        name,
        typeof value === 'string' && value.trim() ? value : JSON.stringify(value),
      ]),
    ),
  };
};

type Asker = { chat: string; name: string; text: string };

export type Says = {
  request: Describe;
  label: string;
  customer: string;
  message: string;
  approveButton: string;
  denyButton: string;
};

export function createRequest(
  requests: Request[],
  { id, asker, isForStaff }: { id: string; asker: Asker; isForStaff: boolean },
  says: Says,
) {
  const works = requests.map(({ tool, input }) => says.request({ tool, input, ...asker }));

  function create(hasRows: boolean) {
    const bodies = works.map((work, index) => {
      if ('type' in work) {
        return work;
      }

      const isFirst = index === 0;
      const isLast = index === works.length - 1;

      return createBody({
        label: says.label,
        title: work.title,
        rows: [
          ...(isForStaff && isFirst ? [[says.customer, asker.name] as [string, string]] : []),
          ...(hasRows ? Object.entries(work.rows) : []),
        ],
        message: isForStaff && isLast ? { label: says.message, text: asker.text } : undefined,
      });
    });
    const [first] = bodies;
    const body: Box =
      first && bodies.length === 1
        ? first
        : { type: 'box', layout: 'vertical', spacing: 'xxl', contents: bodies };

    return createCard(`${asker.name}: ${says.label}`, body, {
      left: { label: says.denyButton, data: `${SCOPE}/deny/${asker.chat}/${id}` },
      right: { label: says.approveButton, data: `${SCOPE}/approve/${asker.chat}/${id}` },
    });
  }

  const card = create(true);

  if (new TextEncoder().encode(JSON.stringify(card)).length <= MAX_CARD_SIZE) {
    return { texts: [], card };
  }

  const texts = works.flatMap((work) =>
    'type' in work
      ? []
      : [[work.title, ...Object.entries(work.rows).map((row) => row.join(': '))].join('\n')],
  );

  const parts = splitText(texts.join('\n\n'));

  // LINE takes five messages with the card, and a person must see all of the input.
  return parts.length > 4 ? null : { texts: parts, card: create(false) };
}

export function readTap(data: string) {
  const [scope, decision, chat, id] = data.split('/');

  return scope === SCOPE && chat && id ? { approved: decision === 'approve', chat, id } : null;
}

export const showWork = (requests: Request[]) =>
  requests.map(({ tool, input }) => `${tool} ${JSON.stringify(input)}`).join(', ');
