import { useState } from 'preact/hooks';

import { cn } from '#page/utils/cn';
import type { ChatMessage } from '#shared/message';

type Props = {
  picture: NonNullable<ChatMessage['picture']>;
  isMine: boolean;
  onRender: () => void;
};

export function Picture({ picture, isMine, onRender }: Readonly<Props>) {
  const { url, link } = picture;
  const [state, setState] = useState<'loading' | 'shown' | 'broken'>('loading');
  const name = link ? 'image' : 'sticker';

  if (state === 'broken') {
    return (
      <p class="max-w-61.5 rounded-bubble bg-theirs px-3 py-2 text-note wrap-anywhere text-error">
        The {name} did not load: {url}
      </p>
    );
  }

  const image = (
    <img
      class={cn(
        link ? 'max-h-80 max-w-61.5 rounded-bubble' : 'size-37 object-contain',
        state === 'loading' && 'size-37 bg-pill/20',
      )}
      src={url}
      alt={`${link ? 'Image' : 'Sticker'} from ${isMine ? 'you' : 'your bot'}`}
      onLoad={() => {
        setState('shown');
        requestAnimationFrame(onRender);
      }}
      onError={() => {
        setState('broken');
        requestAnimationFrame(onRender);
      }}
    />
  );

  return link ? (
    <a class="rounded-bubble" href={link} target="_blank" rel="noreferrer">
      {image}
    </a>
  ) : (
    image
  );
}
