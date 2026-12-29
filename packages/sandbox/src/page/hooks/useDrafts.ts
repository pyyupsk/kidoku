import { useEffect, useState } from 'preact/hooks';

import { saveCard } from '#page/lib/send';
import { type Draft, nameCard } from '#page/utils/draft';
import type { Card, Edit } from '#shared/card';

// The edits that are not in the files yet. They stay while the page shows a chat.
export function useDrafts(onSave: (card: Card) => void) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const isUnsaved = Object.values(drafts).some(({ edits }) => edits.length > 0);

  const edit = (card: Card, edits: Edit[], undone: Edit[] = []) =>
    setDrafts((all) => ({ ...all, [nameCard(card)]: { version: card.version, edits, undone } }));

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

    const [error, saved] = await saveCard(card, sent);

    if (error) {
      setDrafts((all) => ({ ...all, [name]: { edits: sent, ...all[name], error: error.message } }));

      return;
    }

    onSave(saved);
    // Someone can type while the page saves. The last edit can then be longer than the sent one.
    setDrafts((all) => {
      const edits = all[name]?.edits ?? [];
      const isLonger = edits[sent.length - 1] !== sent.at(-1);
      const rest = edits.slice(isLonger ? sent.length - 1 : sent.length);

      return { ...all, [name]: { version: saved.version, edits: rest, isSaved: true } };
    });
  }

  return { drafts, edit, save };
}
