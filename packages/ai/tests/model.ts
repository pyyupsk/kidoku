import { MockLanguageModelV4 } from 'ai/test';

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

type Reply = string | { cut: string } | { tools: Record<string, object> };

// Each call of the model takes the next reply. 'fail' throws, 'stop' never ends, and `cut` is too long.
export function createModel(replies: Reply[] | ((call: number) => string)) {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const call = model.doGenerateCalls.length;
      const reply =
        typeof replies === 'function' ? replies(call) : (replies[call - 1] ?? 'no reply left');

      if (reply === 'fail') {
        throw new Error('overloaded');
      }

      if (reply === 'stop') {
        return new Promise(() => {});
      }

      if (typeof reply === 'object' && 'cut' in reply) {
        return {
          content: [{ type: 'text', text: reply.cut }],
          finishReason: { unified: 'length', raw: undefined },
          usage,
          warnings: [],
        };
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
