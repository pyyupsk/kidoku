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

type Refusal = { message?: string; details?: { message: string; property?: string }[] };

// The reasons that LINE gives, or the first line of any other answer.
export function readReasons({ response }: Call) {
  if (typeof response === 'string') {
    return [response.split('\n')[0]];
  }

  const { message, details } = (response ?? {}) as Refusal;

  return (
    details?.map((detail) => [detail.property, detail.message].filter(Boolean).join(': ')) ?? [
      message,
    ]
  );
}
