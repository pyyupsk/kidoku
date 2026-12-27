export function BotFace({ isWaiting = false }: Readonly<{ isWaiting?: boolean }>) {
  return (
    <svg class="face" aria-hidden="true">
      <use href={isWaiting ? '#face-waiting' : '#face-done'} />
    </svg>
  );
}
