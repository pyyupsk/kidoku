type Props = {
  options: { name: string; value: boolean }[];
  value: boolean;
  onChange: (value: boolean) => void;
};

// Two buttons in one row, and one of them is on.
export function Segments({ options, value, onChange }: Readonly<Props>) {
  return (
    <div class="flex rounded-lg bg-soft p-0.75 text-note">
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
