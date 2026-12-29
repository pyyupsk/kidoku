import { useLayoutEffect, useRef, useState } from 'preact/hooks';

type Props<T> = {
  options: { name: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
};

// Buttons in one row, and one of them is on. A block moves behind that one.
export function Segments<T extends string | boolean>({
  options,
  value,
  onChange,
}: Readonly<Props<T>>) {
  const list = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Record<'--left' | '--width', string>>();

  useLayoutEffect(() => {
    if (!list.current) {
      return undefined;
    }

    const measure = () => {
      const picked = list.current?.querySelector<HTMLElement>('[aria-pressed="true"]');

      // A hidden row has no size.
      if (picked?.offsetWidth) {
        setPlace({ '--left': `${picked.offsetLeft}px`, '--width': `${picked.offsetWidth}px` });
      }
    };

    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(list.current);

    return () => sizes.disconnect();
  }, [value]);

  // Each name is also there in bold unseen, so the other buttons stay in place.
  return (
    <div
      ref={list}
      class="relative isolate flex w-fit max-w-full rounded-lg bg-soft p-0.75 text-note"
    >
      {place && (
        <span
          class="absolute inset-y-0.75 left-0 -z-1 w-(--width) translate-x-(--left) rounded-md bg-pick transition-all duration-200 ease-out motion-reduce:transition-none"
          style={place}
          data-block
        />
      )}
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          class="group grid min-h-9 place-items-center rounded-md px-3 text-muted tabular-nums hover:text-ink aria-pressed:text-ink lg:min-h-8"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          <span class="col-start-1 row-start-1 group-aria-pressed:font-semibold">
            {option.name}
          </span>
          <span class="invisible col-start-1 row-start-1 font-semibold" aria-hidden="true">
            {option.name}
          </span>
        </button>
      ))}
    </div>
  );
}
