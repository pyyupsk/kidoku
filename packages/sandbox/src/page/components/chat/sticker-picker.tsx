import type { Sticker } from '#shared/message';

type Props = { onPick: (sticker: Sticker) => void };

// LINE lets any bot send these too.
const STICKERS = [
  ...['1988', '1989', '1990', '1991'].map((stickerId) => ({ packageId: '446', stickerId })),
  ...['10855', '10856', '10857', '10858'].map((stickerId) => ({ packageId: '789', stickerId })),
];

export function StickerPicker({ onPick }: Readonly<Props>) {
  return (
    <ul class="grid grid-cols-4 gap-1" aria-label="Stickers">
      {STICKERS.map(({ packageId, stickerId }) => (
        <li key={stickerId}>
          <button
            type="button"
            class="grid w-full place-items-center rounded-lg p-1.5 hover:bg-field"
            onClick={() => onPick({ type: 'sticker', packageId, stickerId })}
          >
            <img
              class="size-16 object-contain"
              src={`https://stickershop.line-scdn.net/stickershop/v1/sticker/${stickerId}/android/sticker.png`}
              alt={`Sticker ${stickerId}`}
            />
          </button>
        </li>
      ))}
    </ul>
  );
}
