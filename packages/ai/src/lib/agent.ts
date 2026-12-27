import type { ModelMessage } from 'ai';
import type { Context } from 'kidoku';

import { findRequests, type Request } from './approval';

type Part = Exclude<ModelMessage['content'], string>[number];

type AgentStep = { messages: ModelMessage[]; text: string };

export type Agent = {
  tools?: object; // the AI SDK gives undefined for an agent without tools, although its type says no
  generate(options: {
    messages: ModelMessage[];
    abortSignal: AbortSignal;
    onStepStart: (step: { messages: ModelMessage[] }) => Promise<void>;
    onStepEnd: (step: {
      response: { messages: ModelMessage[] };
      text: string;
      finishReason: string;
    }) => Promise<void>;
  }): PromiseLike<{ text: string }>;
};

// The agent stops at this tool, because it has no `execute`. A call that failed has a result.
function callsPerson(messages: ModelMessage[]) {
  const parts = messages.flatMap<Part>(({ content }) =>
    typeof content === 'string' ? [] : content,
  );

  return parts.some(
    (part) =>
      part.type === 'tool-call' &&
      part.toolName === 'callPerson' &&
      !parts.some((other) => other.type === 'tool-result' && other.toolCallId === part.toolCallId),
  );
}

export type Result = {
  text: string;
  messages: ModelMessage[];
  requests: Request[];
  needsPerson: boolean;
};

// A cut answer can end in the middle of a promise, or show the inner format of the model.
function readText({ text, finishReason }: { text: string; finishReason: string }) {
  if (finishReason !== 'length') {
    return text;
  }

  console.error('kidoku: the answer was too long and is not sent. Raise `maxOutputTokens`.');

  return '';
}

const MAX_WAIT = 5 * 60_000; // an alarm of a Durable Object can run for 15 minutes

function startAgent(generate: Agent['generate'], messages: ModelMessage[]) {
  let current = Promise.withResolvers<AgentStep>();
  let saved = Promise.withResolvers<void>();
  let isFirst = true;

  // The agent waits for this, so it does nothing new before kidoku saves the step.
  async function save(step: AgentStep) {
    current.resolve(step);
    await saved.promise;
  }

  async function run() {
    try {
      const result = await generate({
        messages,
        abortSignal: AbortSignal.timeout(MAX_WAIT),
        async onStepStart(step) {
          const results = isFirst ? step.messages.slice(messages.length) : [];
          isFirst = false;

          // An approved tool runs before the first step.
          if (results.length > 0) {
            await save({ messages: results, text: '' });
          }
        },
        onStepEnd: (step) => save({ messages: step.response.messages, text: readText(step) }),
      });
      current.resolve({ messages: [], text: result.text });
    } catch (error) {
      current.reject(error);
    }
  }

  const ended = run();

  return {
    next() {
      const last = saved;
      current = Promise.withResolvers();
      saved = Promise.withResolvers();
      last.resolve();

      return current.promise;
    },
    async end() {
      saved.resolve();
      await ended;
    },
  };
}

// Saves each step of an agent, so a later run continues after the last one.
export async function runAgent(
  generate: Agent['generate'],
  messages: ModelMessage[],
  step: Context<unknown>['step'],
): Promise<Result> {
  const history = [...messages];
  let agent: ReturnType<typeof startAgent> | undefined;

  for (let index = 0; ; index++) {
    // oxlint-disable-next-line no-await-in-loop -- each step needs the one before it
    const { messages: added, text } = await step(`ai:${index}`, () => {
      agent ??= startAgent(generate, [...history]);

      return agent.next();
    });
    history.push(...added);

    const requests = findRequests(added);
    const needsPerson = callsPerson(added);

    // After the results of tools, the model speaks again.
    if (added.at(-1)?.role !== 'tool' || requests.length > 0 || needsPerson) {
      // oxlint-disable-next-line no-await-in-loop -- the loop ends here
      await agent?.end();

      return { text: text.trim(), messages: history, requests, needsPerson };
    }
  }
}
