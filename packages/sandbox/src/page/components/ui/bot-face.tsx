import { cn } from '#page/utils/cn';

type Props = { isAvatar?: boolean; isWaiting?: boolean };

export function BotFace({ isAvatar = false, isWaiting = false }: Readonly<Props>) {
  return (
    <svg
      class={cn('shrink-0', isAvatar ? 'size-8.5 rounded-full bg-paper p-1' : 'size-7.5')}
      aria-hidden="true"
    >
      <use href={isWaiting ? '#face-waiting' : '#face-done'} />
    </svg>
  );
}
