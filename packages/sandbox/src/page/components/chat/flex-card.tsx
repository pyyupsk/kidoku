import type { FlexMessageElement } from 'line-flex-message-preview/element';
import type { HTMLAttributes, TargetedEvent } from 'preact';

import type { Action } from '#shared/message';

type Props = {
  card: object;
  label: string;
  // Each part then says where it is in the card.
  isAnnotated?: boolean;
  onClick?: (event: MouseEvent) => void;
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
  return (
    <flex-message
      class="w-75 min-w-0"
      message={card}
      annotate={props.isAnnotated}
      onClick={props.onClick}
      onPointerMove={props.onPointerMove}
      onPointerLeave={props.onPointerLeave}
      aria-label={label}
      onKeyDown={clickWithEnter}
      onflex-message-action={({ detail }) => onTap?.(detail.action)}
      onflex-message-render={({ currentTarget }) => {
        if (onTap) {
          addKeyboard(currentTarget);
        }

        onRender?.();
      }}
    />
  );
}
