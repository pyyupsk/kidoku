import type { Icon as TablerIcon } from '@tabler/icons-preact';
import type { PropsWithChildren } from 'preact/compat';

type Props = {
  icon: TablerIcon;
  isCurrent: boolean;
  onClick: () => void;
};

export function NavItem({
  icon: Icon,
  isCurrent,
  onClick,
  children,
}: Readonly<PropsWithChildren<Props>>) {
  return (
    <button
      type="button"
      class="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 text-start text-muted hover:text-ink aria-[current]:bg-pick aria-[current]:font-semibold aria-[current]:text-ink max-lg:aria-[current]:bg-soft lg:min-h-9"
      aria-current={isCurrent ? 'true' : undefined}
      onClick={onClick}
    >
      <Icon class="shrink-0" size={16} stroke={1.75} aria-hidden="true" />
      {children}
    </button>
  );
}
