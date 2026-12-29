import { nameCard, type useDrafts } from '#page/hooks/useDrafts';
import type { Card } from '#shared/card';

import { CardEditor } from './card-editor';
import { CardList } from './card-list';

type Props = {
  cards?: Card[];
  opened?: string;
  drafts: ReturnType<typeof useDrafts>;
  onOpen: (name?: string) => void;
};

export function CardsPage({ cards, opened, drafts, onOpen }: Readonly<Props>) {
  const card = cards?.find((item) => nameCard(item) === opened);

  if (!card?.message) {
    return (
      <CardList cards={cards} drafts={drafts.drafts} onOpen={(item) => onOpen(nameCard(item))} />
    );
  }

  return (
    <CardEditor
      key={opened}
      card={{ ...card, message: card.message }}
      draft={drafts.drafts[nameCard(card)]}
      onEdit={(edits) => drafts.edit(card, edits)}
      onSave={(edits) => drafts.save(card, edits)}
      onClose={() => onOpen()}
    />
  );
}
