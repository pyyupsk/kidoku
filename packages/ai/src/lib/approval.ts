import type { ModelMessage } from 'ai';
import type { Plugin } from 'kidoku';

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

export function createCard(
  request: string,
  { chat, id }: { chat: string; id: string },
  says: { question: string; approveButton: string; denyButton: string },
): Reply {
  return [
    // A card cuts a long text, and a person must see all that they allow.
    ...splitText(request).slice(0, 4),
    {
      type: 'template',
      altText: says.question,
      template: {
        type: 'confirm',
        text: says.question,
        actions: [
          { type: 'postback', label: says.approveButton, data: `${SCOPE}/approve/${chat}/${id}` },
          { type: 'postback', label: says.denyButton, data: `${SCOPE}/deny/${chat}/${id}` },
        ],
      },
    },
  ];
}

export function readTap(data: string) {
  const [scope, decision, chat, id] = data.split('/');

  return scope === SCOPE && chat && id ? { approved: decision === 'approve', chat, id } : null;
}
