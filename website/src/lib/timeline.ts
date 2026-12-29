type Kind = 'message' | 'answer' | 'done' | 'failed' | 'wait';
type Part = [start: number, length: number, kind: Kind, text: string];

type Scene = {
  id: string;
  name: string;
  text: string;
  line: Part[];
  storage: Part[];
  code: Part[];
};

const RECEIVE: Part[] = [
  [1, 3, 'done', 'sends'],
  [4, 3, 'wait', 'got it'],
];

// The time goes from column 1 to 16. The waits of 1 and 2 seconds are the real ones of kidoku.
const SCENES: Scene[] = [
  {
    id: 'none',
    name: 'No problem',
    text: 'Your handler runs once, and LINE takes the answer. Then the storage is empty.',
    line: [...RECEIVE, [11, 2, 'done', '200']],
    storage: [
      [4, 9, 'message', 'ping'],
      [9, 4, 'answer', 'pong'],
    ],
    code: [[5, 4, 'done', 'runs']],
  },
  {
    id: 'line',
    name: 'LINE is down',
    text: 'LINE fails two times. kidoku sends the saved answer again, and your handler does not run a second time.',
    line: [
      ...RECEIVE,
      [7, 2, 'failed', '500'],
      [9, 2, 'wait', '1 s'],
      [11, 2, 'failed', '500'],
      [13, 2, 'wait', '2 s'],
      [15, 2, 'done', '200'],
    ],
    storage: [
      [4, 13, 'message', 'ping'],
      [7, 10, 'answer', 'pong'],
    ],
    code: [[5, 2, 'done', 'runs']],
  },
  {
    id: 'code',
    name: 'Handler fails',
    text: 'Your handler throws an error two times. kidoku still has the message, so it runs the handler again.',
    line: [...RECEIVE, [15, 2, 'done', '200']],
    storage: [
      [4, 13, 'message', 'ping'],
      [14, 3, 'answer', 'pong'],
    ],
    code: [
      [5, 2, 'failed', 'fails'],
      [7, 1, 'wait', '1 s'],
      [8, 2, 'failed', 'fails'],
      [10, 2, 'wait', '2 s'],
      [12, 2, 'done', 'runs'],
    ],
  },
  {
    id: 'worker',
    name: 'Worker stops',
    text: 'The Worker stops in the middle of the work. A new one finds the message in the storage and starts again.',
    line: [...RECEIVE, [15, 2, 'done', '200']],
    storage: [
      [4, 13, 'message', 'ping'],
      [13, 4, 'answer', 'pong'],
    ],
    code: [
      [5, 3, 'failed', 'stops'],
      [10, 3, 'done', 'runs'],
    ],
  },
];

const LANES = [
  { key: 'line', name: 'LINE' },
  { key: 'storage', name: 'Storage' },
  { key: 'code', name: 'Your code' },
] as const;

const drawPart = ([start, length, kind, text]: Part) =>
  `<span class="timeline-${kind}" style="--start:${start};--length:${length}">${text}</span>`;

const drawLanes = (scene: Scene) =>
  LANES.map(
    ({ key, name }) =>
      `<span class="timeline-name">${name}</span><div class="timeline-lane">${scene[key].map(drawPart).join('')}</div>`,
  ).join('');

const drawChoice = ({ id, name }: Scene, index: number) =>
  `<label><input type="radio" name="timeline" value="${id}" autocomplete="off" class="sr-only"${index === 0 ? ' checked' : ''} />${name}</label>`;

/** Draws where a message is while kidoku answers it, for each problem that a reader can select. */
export function drawTimeline(text: string) {
  const choices = SCENES.map(drawChoice).join('');
  const lanes = SCENES.map(
    (scene) => `<div data-scene="${scene.id}" class="timeline-scene">${drawLanes(scene)}</div>`,
  ).join('');
  const texts = SCENES.map((scene) => `<p data-scene="${scene.id}">${scene.text}</p>`).join('');

  return `<p>${text}</p><div class="timeline" data-pagefind-ignore><fieldset class="timeline-choices"><legend class="sr-only">Select a problem</legend>${choices}</fieldset><div aria-hidden="true">${lanes}</div><div class="timeline-text">${texts}</div></div>`;
}
