import type { ModelMessage } from 'ai';
import type { Context } from 'kidoku';

type AgentStep = { messages: ModelMessage[]; text: string };

export type Agent = {
  generate(options: {
    messages: ModelMessage[];
    abortSignal: AbortSignal;
    onStepEnd: (step: { response: { messages: ModelMessage[] }; text: string }) => Promise<void>;
  }): PromiseLike<{ text: string }>;
};

const MAX_WAIT = 5 * 60_000; // an alarm of a Durable Object can run for 15 minutes

function startAgent(generate: Agent['generate'], messages: ModelMessage[]) {
  let current = Promise.withResolvers<AgentStep>();
  let saved = Promise.withResolvers<void>();

  async function run() {
    try {
      const { text } = await generate({
        messages,
        abortSignal: AbortSignal.timeout(MAX_WAIT),
        async onStepEnd(step) {
          current.resolve({ messages: step.response.messages, text: step.text });
          // The agent waits here, so it does nothing new before kidoku saves this step.
          await saved.promise;
        },
      });
      current.resolve({ messages: [], text });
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
) {
  const history = [...messages];
  let agent: ReturnType<typeof startAgent> | undefined;

  for (let index = 0; ; index++) {
    // oxlint-disable-next-line no-await-in-loop -- each step needs the one before it
    const { messages: added, text } = await step(`ai:${index}`, () => {
      agent ??= startAgent(generate, [...history]);

      return agent.next();
    });
    history.push(...added);

    // After the results of tools, the model speaks again.
    if (added.at(-1)?.role !== 'tool') {
      // oxlint-disable-next-line no-await-in-loop -- the loop ends here
      await agent?.end();

      return text.trim();
    }
  }
}
