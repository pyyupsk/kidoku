import { useEffect, useState } from 'preact/hooks';

import { saveCard } from '#page/send';
import type { Card, Edit } from '#shared/card';

export type Draft = { version?: string; edits: Edit[]; error?: string };

export const nameCard = ({ file, name }: Card) => `${file}/${name}`;

// The edits that are not in the files yet. They stay while the page shows a chat.
export function useDrafts(onSave: (card: Card) => void) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const isUnsaved = Object.values(drafts).some(({ edits }) => edits.length > 0);

  const edit = (card: Card, edits: Edit[]) =>
    setDrafts((all) => ({ ...all, [nameCard(card)]: { version: card.version, edits } }));

  useEffect(() => {
    if (!isUnsaved) {
      return undefined;
    }

    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);

    return () => window.removeEventListener('beforeunload', warn);
  }, [isUnsaved]);

  async function save(card: Card, sent: Edit[]) {
    const name = nameCard(card);

    try {
      const saved = await saveCard(card, sent);
      onSave(saved);
      // Someone can type while the page saves. The last edit can then be longer than the sent one.
      setDrafts((all) => {
        const edits = all[name]?.edits ?? [];
        const isLonger = edits[sent.length - 1] !== sent.at(-1);
        const rest = edits.slice(isLonger ? sent.length - 1 : sent.length);

        return { ...all, [name]: { version: saved.version, edits: rest } };
      });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      setDrafts((all) => ({ ...all, [name]: { edits: sent, ...all[name], error: reason } }));
    }
  }

  return { drafts, edit, save };
}
