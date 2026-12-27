import { simulate } from '#page/send';
import { isProblem, type Problem, PROBLEMS } from '#shared/problem';

export function ProblemPicker({ problem }: Readonly<{ problem: Problem }>) {
  return (
    <div class="mb-4 text-note">
      <label class="mb-1 block font-semibold" for="problem">
        Simulate
      </label>
      <select
        id="problem"
        class="min-h-10 w-full rounded-md border border-muted bg-panel px-2"
        aria-describedby="problem-hint"
        value={problem}
        onChange={({ currentTarget: { value } }) => {
          if (isProblem(value)) {
            void simulate(value);
          }
        }}
      >
        {Object.entries(PROBLEMS).map(([value, { name }]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <p id="problem-hint" class="mt-1 text-muted empty:hidden">
        {PROBLEMS[problem].hint}
      </p>
    </div>
  );
}
