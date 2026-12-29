import { IconCheck } from '@tabler/icons-preact';

import { cn } from '#page/utils/cn';
import type { Draft } from '#page/utils/draft';
import { type Card, type CardMessage, findBadNames, listNames } from '#shared/card';

type Props = { card: Card; message: CardMessage; draft?: Draft; isOld: boolean };

type Status = { text: string; tone?: 'error' | 'saved' };

const TONES = { error: 'text-error', saved: 'text-ink' };

function readUnsaved({ name, values = [] }: Card, message: CardMessage): Status {
  const [bad] = findBadNames(message);

  if (bad) {
    return {
      text: `${bad} is only text, because a name has only letters and numbers.`,
      tone: 'error',
    };
  }

  const added = listNames(message).filter((value) => !values.includes(value));

  return {
    text:
      added.length > 0
        ? `Not saved. Save also adds ${added.join(', ')} to ${name}, and your bot must then give it.`
        : 'Not saved.',
  };
}

// What the person must know about the card now. The first one is the most important.
function readStatus({ card, message, draft, isOld }: Props): Status {
  const { file, readOnly, problems = [] } = card;

  if (isOld) {
    return {
      text: 'The file changed after you started, so the page shows the file.',
      tone: 'error',
    };
  }

  if (draft?.error) {
    return { text: draft.error, tone: 'error' };
  }

  if (draft?.edits.length) {
    return readUnsaved(card, message);
  }

  if (problems.length > 0) {
    return { text: `LINE refuses this card. ${problems.join('. ')}`, tone: 'error' };
  }

  if (readOnly) {
    return { text: `You can only look at this card. ${readOnly}` };
  }

  return draft?.isSaved
    ? { text: `Saved in cards/${file}.`, tone: 'saved' }
    : { text: 'Select a part to change it, or double-click a text to write.' };
}

export function CardStatus(props: Readonly<Props>) {
  const { text, tone } = readStatus(props);

  return (
    <output class="pb-3 text-note wrap-anywhere">
      <span
        key={text}
        class={cn(tone ? TONES[tone] : 'text-muted', 'appear flex items-center gap-1.5')}
      >
        {tone === 'saved' && (
          <IconCheck class="text-good" size={16} stroke={2.5} aria-hidden="true" />
        )}
        {text}
      </span>
    </output>
  );
}
