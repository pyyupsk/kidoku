type Props<T> = {
  options: { name: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
};

// Buttons in one row, and one of them is on.
export function Segments<T extends string | boolean>({
  options,
  value,
  onChange,
}: Readonly<Props<T>>) {
  return (
    <div class="flex w-fit max-w-full rounded-lg bg-soft p-0.75 text-note">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          class="min-h-9 rounded-md px-3 text-muted tabular-nums hover:text-ink aria-pressed:bg-pick aria-pressed:font-semibold aria-pressed:text-ink lg:min-h-8"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}
