import { jsonSchema, type Tool } from 'ai';

/**
 * A tool that lets the agent hand the chat over to a person. Add it to the `tools` of your agent
 * under the name `callPerson`, and set `handoff` in `ai()`.
 */
export const callPerson: Tool<Record<string, never>, never> = {
  description:
    'Hands this chat over to a person of the staff. Use it when the customer asks for a person, or when you cannot help.',
  // It has no `execute`, so the agent stops here, and ai() starts the handoff.
  inputSchema: jsonSchema({ type: 'object', properties: {}, additionalProperties: false }),
};
