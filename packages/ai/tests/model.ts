import { MockLanguageModelV4 } from 'ai/test';

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

type Reply = string | { tools: Record<string, object> };

// Each call of the model takes the next reply. 'fail' throws, and 'stop' never ends.
export function createModel(replies: Reply[]) {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const call = model.doGenerateCalls.length;
      const reply = replies[call - 1] ?? 'no reply left';

      if (reply === 'fail') {
        throw new Error('overloaded');
      }

      if (reply === 'stop') {
        return new Promise(() => {});
      }

      const isText = typeof reply === 'string';

      return {
        content: isText
          ? [{ type: 'text', text: reply }]
          : Object.entries(reply.tools).map(([toolName, input]) => ({
              type: 'tool-call',
              toolCallId: `${toolName}-${call}`,
              toolName,
              input: JSON.stringify(input),
            })),
        finishReason: { unified: isText ? 'stop' : 'tool-calls', raw: undefined },
        usage,
        warnings: [],
      };
    },
  });

  return model;
}
