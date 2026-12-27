export type Call = {
  id: number;
  kind: 'text' | 'tap' | 'reply' | 'push' | 'name' | 'check' | 'loading' | 'other';
  // The chat that the call is about.
  chat?: string;
  path: string;
  time: number;
  // Missing when nothing answered.
  status?: number;
  request?: unknown;
  response?: unknown;
};

export const isFailed = ({ status }: Call) => status === undefined || status >= 400;

// The reason that LINE gives, or the first line of any other answer.
export function readReason({ response }: Call) {
  if (typeof response === 'string') {
    return response.split('\n')[0];
  }

  return typeof response === 'object' && response !== null && 'message' in response
    ? String(response.message)
    : undefined;
}
