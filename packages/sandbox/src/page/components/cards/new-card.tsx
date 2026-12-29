import { useRef, useState } from 'preact/hooks';

import { Button } from '#components/ui/button';
import { Input } from '#components/ui/field';
import { createCard } from '#page/lib/send';
import { nameCard } from '#page/utils/draft';

export function NewCard({ onCreate }: Readonly<{ onCreate: (name: string) => void }>) {
  const input = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string>();

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    const [error, card] = await createCard(input.current?.value.trim() ?? '');

    if (error) {
      setProblem(error.message);
    } else {
      onCreate(nameCard(card));
    }
  }

  return (
    <form
      class="flex flex-wrap items-center gap-2"
      onSubmit={(event) => void handleSubmit(event)}
      onInput={() => setProblem(undefined)}
    >
      <div class="w-44">
        <Input
          ref={input}
          size="small"
          name="name"
          aria-label="Name of the new card"
          placeholder="Name, such as order"
          required
        />
      </div>
      <Button type="submit">New card</Button>
      <output class="w-full text-note wrap-anywhere text-error empty:hidden">{problem}</output>
    </form>
  );
}
