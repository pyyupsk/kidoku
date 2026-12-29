import { createRequest, describe } from '@repo/packages/ai/src/lib/approval.ts';

/** Draws the request of Mali for a refund, with the texts that @kidoku/ai has when a bot gives no others. */
export function createApproval(text: string) {
  const request = createRequest(
    [{ id: 'sample', tool: 'refund', input: { amount: 590 } }],
    { id: 'sample', asker: { chat: 'sample', name: 'Mali', text }, isForStaff: true },
    {
      request: describe,
      label: 'Needs approval',
      customer: 'Customer',
      message: 'Message',
      approveButton: 'Allow',
      denyButton: 'Do not allow',
    },
  );

  if (!request) {
    throw new Error('The sample of the approval is too long for a card.');
  }

  return request.card;
}
