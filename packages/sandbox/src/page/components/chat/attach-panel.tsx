import { IconMapPin, IconPhoto, IconSticker2 } from '@tabler/icons-preact';

import { Button } from '#components/ui/button';
import { Reveal } from '#components/ui/reveal';
import type { Place, Sticker } from '#shared/message';

import { LocationForm } from './location-form';
import { StickerPicker } from './sticker-picker';

export type AttachView = 'sticker' | 'location';

type Props = {
  isOpen: boolean;
  view?: AttachView;
  problem: string;
  onView: (view: AttachView) => void;
  onImage: () => void;
  onSend: (message: Sticker | Place) => void;
};

const VIEWS = [
  { view: 'sticker', label: 'Sticker', Icon: IconSticker2 },
  { view: 'location', label: 'Location', Icon: IconMapPin },
] as const;

export function AttachPanel({ isOpen, view, problem, ...props }: Readonly<Props>) {
  return (
    <Reveal isOpen={isOpen}>
      <fieldset class="grid min-w-0 gap-3 bg-theirs px-3 pt-3" id="attach" aria-label="Send more">
        <div class="grid grid-cols-3 gap-2">
          <Button class="justify-center" onClick={props.onImage}>
            <IconPhoto size={16} aria-hidden="true" />
            Image
          </Button>
          {VIEWS.map(({ view: name, label, Icon }) => (
            <Button
              key={name}
              class="justify-center"
              tone={view === name ? 'strong' : 'soft'}
              aria-pressed={view === name}
              onClick={() => props.onView(name)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </Button>
          ))}
        </div>
        {problem && (
          <p class="text-note text-error" role="alert">
            {problem}
          </p>
        )}
        {view === 'sticker' && <StickerPicker onPick={props.onSend} />}
        {view === 'location' && <LocationForm onSend={props.onSend} />}
      </fieldset>
    </Reveal>
  );
}
