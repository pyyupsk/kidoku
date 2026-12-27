type Props = { size: string; isWaiting?: boolean };

export function BotFace({ size, isWaiting = false }: Readonly<Props>) {
  return (
    <svg class={size} aria-hidden="true">
      <use href={isWaiting ? '#face-waiting' : '#face-done'} />
    </svg>
  );
}
