import type { FlexMessageElement } from 'line-flex-message-preview/element';
import type { HTMLAttributes, TargetedEvent } from 'preact';
import { useRef } from 'preact/hooks';

import { cn } from '#page/utils/cn';
import type { Action } from '#shared/message';

import { CarouselButtons } from './carousel-buttons';

type Props = {
  card: object;
  label: string;
  // Each part then says where it is in the card.
  isAnnotated?: boolean;
  onClick?: (event: MouseEvent) => void;
  onDblClick?: () => void;
  onPointerMove?: (event: PointerEvent) => void;
  onPointerLeave?: () => void;
  onRender?: () => void;
  onTap?: (action: Action) => void;
};

declare module 'preact' {
  // oxlint-disable-next-line typescript/no-namespace -- Preact finds the types of an element here
  namespace JSX {
    interface IntrinsicElements {
      'flex-message': HTMLAttributes<FlexMessageElement> & {
        message: object;
        annotate?: boolean;
        'onflex-message-render': (event: TargetedEvent<FlexMessageElement>) => void;
        'onflex-message-action': (event: HTMLElementEventMap['flex-message-action']) => void;
      };
    }
  }
}

// A carousel with room to spare stands in the middle.
const styles = new CSSStyleSheet();
styles.replaceSync('.track { justify-content: safe center; }');

function addStyles({ shadowRoot }: FlexMessageElement) {
  if (shadowRoot && !shadowRoot.adoptedStyleSheets.includes(styles)) {
    shadowRoot.adoptedStyleSheets.push(styles);
  }
}

// A carousel needs all the room there is, from edge to edge.
export const isCarousel = (card: object) => 'type' in card && card.type === 'carousel';

// The renderer makes its buttons for a mouse only.
function addKeyboard({ shadowRoot }: FlexMessageElement) {
  for (const button of shadowRoot?.querySelectorAll<HTMLElement>('.act') ?? []) {
    button.tabIndex = 0;
    button.role = 'button';
  }
}

function clickWithEnter(event: KeyboardEvent) {
  const [button] = event.composedPath();

  if (event.key === 'Enter' && button instanceof HTMLElement) {
    button.click();
  }
}

export function FlexCard({ card, label, onRender, onTap, ...props }: Readonly<Props>) {
  const element = useRef<FlexMessageElement>(null);

  const message = (
    <flex-message
      ref={element}
      class={cn(!isCarousel(card) && 'w-75 min-w-0')}
      message={card}
      annotate={props.isAnnotated}
      onClick={props.onClick}
      onDblClick={props.onDblClick}
      onPointerMove={props.onPointerMove}
      onPointerLeave={props.onPointerLeave}
      aria-label={label}
      onKeyDown={clickWithEnter}
      onflex-message-action={({ detail }) => onTap?.(detail.action)}
      onflex-message-render={({ currentTarget }) => {
        addStyles(currentTarget);

        if (onTap) {
          addKeyboard(currentTarget);
        }

        onRender?.();
      }}
    />
  );

  return isCarousel(card) ? (
    <div class="relative min-w-0 flex-1">
      {message}
      <CarouselButtons card={element} />
    </div>
  ) : (
    message
  );
}
