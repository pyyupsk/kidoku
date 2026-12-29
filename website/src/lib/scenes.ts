export type Step = { at: number; time?: string; text: string };

export type Scene = {
  id: string;
  name: string;
  question: string;
  steps: Step[];
  answer: { at: number; text: string };
};

// The waits of 1 and 2 seconds are the real ones of kidoku.
export const SCENES: Scene[] = [
  {
    id: 'down',
    name: 'LINE is down',
    question: 'order tea',
    steps: [
      { at: 900, text: 'Stored the message' },
      { at: 1700, text: 'LINE failed with 500. Next try in 1 s' },
      { at: 2700, text: 'LINE failed with 500. Next try in 2 s' },
      { at: 4700, text: 'LINE is back. Sent the saved answer' },
    ],
    answer: { at: 4900, text: 'One tea, got it.' },
  },
  {
    id: 'slow',
    name: 'The AI is slow',
    question: 'Which tea helps me sleep?',
    steps: [
      { at: 900, time: '0 s', text: 'Stored the message, and told LINE' },
      { at: 1700, time: '1 s', text: 'Asked the AI' },
      { at: 3000, time: '60 s', text: 'The reply token expired' },
      { at: 4300, time: '75 s', text: 'The AI answered. Sent a push message' },
    ],
    answer: { at: 4500, text: 'Chamomile. It has no caffeine.' },
  },
  {
    id: 'stop',
    name: 'The Worker stops',
    question: 'order tea',
    steps: [
      { at: 900, text: 'Stored the message' },
      { at: 1700, text: 'The Worker stopped before it answered' },
      { at: 3200, text: 'Started again from the stored message' },
      { at: 4000, text: 'Sent the answer' },
    ],
    answer: { at: 4200, text: 'One tea, got it.' },
  },
];
