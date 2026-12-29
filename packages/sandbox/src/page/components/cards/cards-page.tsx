import { useEffect, useRef } from 'preact/hooks';

import type { useDrafts } from '#page/hooks/useDrafts';
import { nameCard } from '#page/utils/draft';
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
  const last = useRef<string>(undefined);

  useEffect(() => {
    last.current = opened || last.current;
  }, [opened]);

  // The list would show for a moment before the card.
  if (!cards && opened) {
    return <div class="flex-1 bg-panel lg:rounded-2xl" />;
  }

  if (!card?.message) {
    return <CardList last={last.current} cards={cards} drafts={drafts.drafts} onOpen={onOpen} />;
  }

  return (
    <CardEditor
      key={opened}
      card={{ ...card, message: card.message }}
      draft={drafts.drafts[nameCard(card)]}
      onEdit={(edits, undone) => drafts.edit(card, edits, undone)}
      onSave={(edits) => drafts.save(card, edits)}
      onClose={() => onOpen()}
    />
  );
}
