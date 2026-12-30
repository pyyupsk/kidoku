import { writeChat } from '#lib/chat.ts';
import { writeFile } from '#utils/address.ts';

/** Writes a page of the docs for a reader that takes Markdown, such as an AI agent. */
export function writePage({
  title,
  description,
  body,
}: Record<'title' | 'description' | 'body', string>) {
  const text = body
    .replaceAll(
      /^```text chat\n([^`]+)\n```/gm,
      (_, chat: string) => `\`\`\`text\n${writeChat(chat)}\n\`\`\``,
    )
    .replaceAll(/^```text timeline\n([^`]+)\n```/gm, '$1') // the picture shows what the page says
    .replaceAll(
      /\]\(\/docs\/([\w-]*)\/?(#[\w-]+)?\)/g,
      (_, page: string, hash = '') => `](${writeFile(page || 'index')}${hash})`,
    );

  return `# ${title}\n\n${description}\n\nAll pages: [llms.txt](/llms.txt)\n\n${text.trim()}\n`;
}
