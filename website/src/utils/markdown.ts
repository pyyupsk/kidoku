// The page draws these lines as cards and buttons. In plain text, a reader needs the words.
const LINES: Record<string, (text: string) => string> = {
  choices: (text) => `bot: ${text}`,
  card: (text) => `bot sends a card: ${text}`,
  order: (item) => `bot sends a card: ${item} [S] [M]`,
  handoff: (name) =>
    `bot sends a card: ${name} wants to talk to a person [Keep it off] [Start the bot]`,
  approval: (text) =>
    `bot sends a card: refund, amount 590, for the message "${text}" [Do not allow] [Allow]`,
};

const writeChat = (chat: string) =>
  chat
    .replace('```text chat', '```text')
    .replaceAll(
      /^(\w+): (.+)$/gm,
      (line, kind: string, text: string) => LINES[kind]?.(text) ?? line,
    );

/** Writes a page of the docs for a reader that takes Markdown, such as an AI agent. */
export function writePage({
  title,
  description,
  body,
}: Record<'title' | 'description' | 'body', string>) {
  const text = body
    .replaceAll(/^```text chat\n[^`]+```/gm, writeChat)
    .replaceAll(/^```text timeline\n([^`]+)\n```/gm, '$1') // the picture shows what the page says
    .replaceAll(
      /\]\(\/docs\/([\w-]*)\/?(#[\w-]+)?\)/g,
      (_, page: string, hash = '') => `](/docs/${page || 'index'}.md${hash})`,
    );

  return `# ${title}\n\n${description}\n\nAll pages: [llms.txt](/llms.txt)\n\n${text.trim()}\n`;
}
