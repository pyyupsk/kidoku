import { applyEdits, type Card, type CardMessage, type Edit } from '#shared/card';

export type Draft = {
  version?: string;
  edits: Edit[];
  // The edits that Undo took away, for Redo. The last one comes back first.
  undone?: Edit[];
  error?: string;
  isSaved?: boolean;
};

export const nameCard = ({ file, name }: Pick<Card, 'file' | 'name'>) => `${file}/${name}`;

// The card with its edits, or the card of the file when the file changed after the first edit.
export function drawDraft(card: Card, message: CardMessage, draft?: Draft) {
  const edits = draft?.edits ?? [];
  const isOld = edits.length > 0 && draft?.version !== card.version;

  return { edits, isOld, drawn: isOld ? message : applyEdits(message, edits) };
}
