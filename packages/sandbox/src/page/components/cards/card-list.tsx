import { FlexCard } from '#components/chat/flex-card';
import type { Card } from '#shared/card';

export function CardList({ cards }: Readonly<{ cards?: Card[] }>) {
  return (
    <section
      class="min-w-0 flex-1 overflow-y-auto overscroll-contain bg-panel px-4 pb-4 -outline-offset-2 lg:rounded-2xl lg:px-7"
      aria-labelledby="cards-title"
    >
      <h2 id="cards-title" class="py-4 text-base font-semibold">
        Cards
      </h2>
      {cards?.length === 0 && (
        <p class="max-w-prose text-note text-muted">
          Save a file in <code>cards/</code> that exports a Flex Message, such as{' '}
          <code>cards/order.ts</code>, and it shows here.
        </p>
      )}
      <div class="flex flex-wrap items-start gap-6">
        {cards?.map(({ file, name, label = '', card, error }) => (
          <figure key={`${file}/${name}`} class="w-full min-w-0 sm:w-83" aria-label={name}>
            <figcaption class="flex flex-wrap items-baseline gap-x-2 pb-2">
              <span class="font-semibold wrap-anywhere">{name}</span>
              {name !== file && <span class="text-xs text-muted">{file}</span>}
            </figcaption>
            {card ? (
              <div class="flex justify-center rounded-2xl bg-sky p-4 scheme-light">
                <FlexCard card={card} label={label} />
              </div>
            ) : (
              <pre class="overflow-x-auto rounded-2xl bg-soft p-4 text-xs text-error">{error}</pre>
            )}
          </figure>
        ))}
      </div>
    </section>
  );
}
