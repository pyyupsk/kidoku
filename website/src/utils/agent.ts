type Page = { origin: string; id: string };

const PROJECT = 'kidoku, a TypeScript framework for LINE bots';

// ChatGPT does not open every .md address, so a chat gets the page itself.
function writeQuestion({ origin, id }: Page) {
  const path = id === 'index' ? '' : `${id}/`;

  return `Read ${origin}/docs/${path} and help me with ${PROJECT}.`;
}

const writeTask = ({ origin, id }: Page) =>
  `Read ${origin}/docs/${id}.md and help me with ${PROJECT}. ${origin}/llms.txt lists all pages.`;

const LINKS = {
  chatgpt: (page: Page) =>
    `https://chatgpt.com/?hints=search&q=${encodeURIComponent(writeQuestion(page))}`,
  claude: (page: Page) => `https://claude.ai/new?q=${encodeURIComponent(writeQuestion(page))}`,
  'claude-code': (page: Page) => `claude-cli://open?q=${encodeURIComponent(writeTask(page))}`,
  codex: (page: Page) => `codex://new?prompt=${encodeURIComponent(writeTask(page))}`,
  cursor: (page: Page) =>
    `https://cursor.com/link/prompt?text=${encodeURIComponent(writeTask(page))}`,
};

export type Agent = keyof typeof LINKS;

/** The address that opens an AI with a question about a page. A person still sends it. */
export const writeLink = (agent: Agent, page: Page) => LINKS[agent](page);
