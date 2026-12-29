import { useEffect, useRef } from 'preact/hooks';

import { FlexCard, isCarousel } from '#components/chat/flex-card';
import { Button } from '#components/ui/button';
import { cn } from '#page/utils/cn';
import { type Draft, drawDraft, nameCard } from '#page/utils/draft';
import type { Card } from '#shared/card';

import { NewCard } from './new-card';

type Props = {
  cards?: Card[];
  drafts: Record<string, Draft>;
  // The card that someone comes back from.
  last?: string;
  onOpen: (name: string) => void;
};

export function CardList({ cards, drafts, last, onOpen }: Readonly<Props>) {
  const list = useRef<HTMLElement>(null);

  useEffect(() => {
    if (last) {
      list.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(last)}"]`)?.focus();
    }
  }, []);

  return (
    <section
      ref={list}
      class="appear min-w-0 flex-1 overflow-y-auto overscroll-contain bg-panel px-4 pb-4 -outline-offset-2 lg:rounded-2xl lg:px-7"
      aria-labelledby="cards-title"
    >
      <div class="flex flex-wrap items-start justify-between gap-x-6 py-3">
        <h2 id="cards-title" class="py-1 text-base font-semibold">
          Cards
        </h2>
        <NewCard onCreate={onOpen} />
      </div>
      {cards?.length === 0 && (
        <p class="max-w-prose text-note text-muted">
          Write a name and select "New card", or save a file in <code>cards/</code> that exports a
          Flex Message.
        </p>
      )}
      <div class="flex flex-wrap items-start gap-6">
        {cards?.map((card) => {
          const { file, name, message, error, readOnly, problems = [] } = card;
          const draft = drafts[nameCard(card)];
          const isUnsaved = Boolean(draft?.edits.length);
          const drawn = message && drawDraft(card, message, draft).drawn;

          return (
            <figure key={nameCard(card)} class="w-full min-w-0 sm:w-83" aria-label={name}>
              <figcaption class="flex min-h-11 flex-wrap items-center gap-x-2 pb-2 lg:min-h-10">
                <span class="font-semibold wrap-anywhere">{name}</span>
                {name !== file && <span class="text-xs text-muted">{file}</span>}
                {isUnsaved && (
                  <span class="rounded-full bg-pick px-2 py-0.5 text-xs font-medium">
                    Not saved
                  </span>
                )}
                {message && (
                  <Button
                    class="ms-auto"
                    aria-label={`${readOnly ? 'View' : 'Edit'} ${name}`}
                    data-card={nameCard(card)}
                    onClick={() => onOpen(nameCard(card))}
                  >
                    {readOnly ? 'View' : 'Edit'}
                  </Button>
                )}
              </figcaption>
              {drawn ? (
                <div
                  class={cn(
                    'flex justify-center overflow-hidden rounded-2xl bg-sky py-4 scheme-light',
                    !isCarousel(drawn.contents) && 'px-4',
                  )}
                >
                  <FlexCard card={drawn.contents} label={drawn.altText} />
                </div>
              ) : (
                <pre class="overflow-x-auto rounded-2xl bg-soft p-4 text-xs text-error">
                  {error}
                </pre>
              )}
              {!isUnsaved && problems.length > 0 && (
                <p class="pt-2 text-note wrap-anywhere text-error">
                  LINE refuses this card. {problems[0]}
                </p>
              )}
            </figure>
          );
        })}
      </div>
    </section>
  );
}
