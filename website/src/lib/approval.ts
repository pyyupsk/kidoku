import { createRequest, describe } from '@repo/packages/ai/src/lib/approval.ts';
import { TEXTS } from '@repo/packages/ai/src/utils/texts.ts';

/** The work that the sample asks for. */
export const REFUND = { tool: 'refund', amount: 590 };

/** Draws the request of Mali for a refund, with the texts that @kidoku/ai has when a bot gives no others. */
export function createApproval(text: string) {
  const request = createRequest(
    [{ id: 'sample', tool: REFUND.tool, input: { amount: REFUND.amount } }],
    { id: 'sample', asker: { chat: 'sample', name: 'Mali', text }, isForStaff: true },
    { ...TEXTS, request: describe },
  );

  if (!request) {
    throw new Error('The sample of the approval is too long for a card.');
  }

  return request.card;
}
