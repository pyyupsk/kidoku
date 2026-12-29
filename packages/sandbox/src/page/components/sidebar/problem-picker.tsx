import { Reveal } from '#components/ui/reveal';
import { simulate } from '#page/lib/send';
import { type Problem, PROBLEMS } from '#shared/problem';

export function ProblemPicker({ problem }: Readonly<{ problem: Problem }>) {
  return (
    <fieldset>
      <legend class="px-2 pb-1.5 text-xs font-medium text-muted">Simulate</legend>
      {(Object.keys(PROBLEMS) as Problem[]).map((value) => {
        const isPicked = value === problem;

        return (
          <div key={value}>
            <label class="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-muted select-none hover:text-ink has-checked:font-semibold has-checked:text-ink lg:min-h-9">
              <input
                type="radio"
                name="problem"
                class="size-4 shrink-0 cursor-pointer appearance-none rounded-full border border-muted transition-all duration-120 ease-out checked:border-5 checked:border-ink motion-reduce:transition-none"
                aria-describedby={isPicked ? 'problem-hint' : undefined}
                checked={isPicked}
                onChange={() => void simulate(value)}
              />
              {PROBLEMS[value].name}
            </label>
            <Reveal isOpen={isPicked}>
              <p
                id={isPicked ? 'problem-hint' : undefined}
                class="ps-8.5 pe-2 pb-2 text-xs text-muted empty:hidden"
              >
                {PROBLEMS[value].hint}
              </p>
            </Reveal>
          </div>
        );
      })}
    </fieldset>
  );
}
