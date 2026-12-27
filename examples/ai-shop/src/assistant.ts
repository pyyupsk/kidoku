import { ai, callPerson } from '@kidoku/ai';
import { createAI } from 'agents/models/ai-sdk';
import { isStepCount, tool, ToolLoopAgent } from 'ai';
import { handoff } from 'kidoku/handoff';
import { z } from 'zod';

import { findOrder, payBack } from './shop';

const refundInput = z.object({ amount: z.number().positive() });

export const person = handoff<Env>({ staff: (env) => env.STAFF_GROUP });

export const assistant = ai<Env>({
  agent: (env, { chat }) =>
    new ToolLoopAgent({
      model: createAI({ binding: env.AI, collectLog: false })('@cf/openai/gpt-oss-120b'),
      instructions: `You work in a T-shirt shop. A T-shirt costs 500 baht, in the sizes S, M and L.
Answer in the language of the customer, in short, plain text without Markdown.
About an order, say only what the tool returns. Find the order before a refund. If a person did not allow a refund, use the tool again only when the customer asks for it again or gives a reason.
Call a person for complaints, or when you do not know the answer.`,
      stopWhen: isStepCount(5),
      maxOutputTokens: 2000, // Workers AI stops at 256, and thinking counts too
      tools: {
        callPerson,
        findOrder: tool({
          description: 'Finds the last order of this customer.',
          inputSchema: z.object({}),
          execute: () => findOrder(chat.id),
        }),
        refund: tool({
          description: 'Pays money back to this customer.',
          inputSchema: refundInput,
          execute: ({ amount }, { toolCallId }) => payBack(chat.id, amount, toolCallId),
        }),
      },
      toolApproval: { refund: 'user-approval' },
    }),
  staff: (env) => env.STAFF_GROUP,
  handoff: person,
  texts: {
    request: ({ input }) => ({
      title: 'Refund',
      rows: { Amount: `${refundInput.parse(input).amount} baht` },
    }),
  },
});
