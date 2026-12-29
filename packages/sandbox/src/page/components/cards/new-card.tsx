import { useRef, useState } from 'preact/hooks';

import { nameCard } from '#page/hooks/useDrafts';
import { createCard } from '#page/send';

export function NewCard({ onCreate }: Readonly<{ onCreate: (name: string) => void }>) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    try {
      onCreate(nameCard(await createCard(input.current?.value.trim() ?? '')));
    } catch (error) {
      setProblem(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <form
      class="flex flex-wrap items-center gap-2"
      onSubmit={(event) => void handleSubmit(event)}
      onInput={() => setProblem(undefined)}
    >
      <input
        ref={input}
        class="h-11 w-44 min-w-0 rounded-lg border border-muted bg-panel px-2.5 text-base placeholder:text-muted lg:h-8 lg:text-note"
        name="name"
        aria-label="Name of the new card"
        placeholder="Name, such as order"
        autocomplete="off"
        spellcheck={false}
        required
      />
      <button type="submit" class="min-h-11 rounded-lg bg-soft px-3 text-note lg:min-h-8">
        New card
      </button>
      <output class="w-full text-note wrap-anywhere text-error empty:hidden">{problem}</output>
    </form>
  );
}
