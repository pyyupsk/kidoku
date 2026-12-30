import { useLayoutEffect, useState } from 'preact/hooks';

import { cn } from '#page/utils/cn';
import type { ChatMessage } from '#shared/message';

type Props = {
  picture: NonNullable<ChatMessage['picture']>;
  isMine: boolean;
  onRender: () => void;
};

export function Picture({ picture, isMine, onRender }: Readonly<Props>) {
  const { kind, url } = picture;
  const [state, setState] = useState<'loading' | 'shown' | 'broken'>('loading');

  useLayoutEffect(() => {
    if (state !== 'loading') {
      onRender();
    }
  }, [state]);

  if (state === 'broken') {
    return (
      <p class="max-w-61.5 rounded-bubble bg-theirs px-3 py-2 text-note wrap-anywhere text-error">
        The {kind} did not load: {url}
      </p>
    );
  }

  const image = (
    <img
      class={cn(
        kind === 'image' ? 'max-h-80 max-w-61.5 rounded-bubble' : 'size-37 object-contain',
        state === 'loading' && 'size-37 bg-pill/20',
      )}
      src={url}
      alt={`${kind === 'image' ? 'Image' : 'Sticker'} from ${isMine ? 'you' : 'your bot'}`}
      onLoad={() => setState('shown')}
      onError={() => setState('broken')}
    />
  );

  return kind === 'image' ? (
    <a class="rounded-bubble" href={picture.link} target="_blank" rel="noreferrer">
      {image}
    </a>
  ) : (
    image
  );
}
