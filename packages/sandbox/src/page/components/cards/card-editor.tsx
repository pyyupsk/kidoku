import { IconArrowBackUp, IconChevronLeft } from '@tabler/icons-preact';
import { useState } from 'preact/hooks';

import { type Draft, drawDraft } from '#page/hooks/useDrafts';
import { addEdit } from '#page/parts';
import { type Card, type CardMessage, type Edit, readPart, splitPath } from '#shared/card';

import { CardCanvas } from './card-canvas';
import { CardStatus } from './card-status';
import { CardUse } from './card-use';
import { PartForm } from './part-form';
import { PartList } from './part-list';

type Props = {
  card: Card & { message: CardMessage };
  draft?: Draft;
  onEdit: (edits: Edit[]) => void;
  onSave: (edits: Edit[]) => Promise<void>;
  onClose: () => void;
};

export function CardEditor({ card, draft, onEdit, onSave, onClose }: Readonly<Props>) {
  const [picked, setPicked] = useState('/contents');
  const { edits, isOld, drawn: message } = drawDraft(card, card.message, draft);
  // An undo can take the picked part away.
  const path = readPart(message, picked) ? picked : '/contents';

  function undo() {
    const last = edits.at(-1);
    onEdit(isOld ? [] : edits.slice(0, -1));

    // Shows the part that the undo changes.
    if (last) {
      setPicked(last.type === 'set' ? splitPath(last.path).parent : last.path);
    }
  }

  return (
    <section
      class="flex min-h-0 min-w-0 flex-1 flex-col bg-panel px-4 pb-4 lg:rounded-2xl lg:px-5"
      aria-labelledby="card-title"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
        <button
          type="button"
          class="-ms-2 grid size-11 place-items-center rounded-lg text-muted hover:text-ink lg:size-8"
          aria-label="All cards"
          onClick={onClose}
        >
          <IconChevronLeft size={20} aria-hidden="true" />
        </button>
        <h2 id="card-title" class="text-base font-semibold wrap-anywhere">
          {card.name}
        </h2>
        <span class="text-xs text-muted">cards/{card.file}</span>
        <div class="ms-auto flex items-center gap-2">
          <button
            type="button"
            class="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-soft px-3 text-note disabled:text-muted lg:min-h-8"
            disabled={edits.length === 0}
            onClick={undo}
          >
            <IconArrowBackUp size={16} aria-hidden="true" />
            {isOld ? 'Drop my edits' : 'Undo'}
          </button>
          <button
            type="button"
            class="min-h-11 rounded-lg bg-ink px-4 text-note font-semibold text-panel disabled:bg-soft disabled:text-muted lg:min-h-8"
            disabled={edits.length === 0 || isOld}
            onClick={() => void onSave(edits)}
          >
            Save
          </button>
        </div>
      </div>
      <CardStatus card={card} message={message} draft={draft} isOld={isOld} />
      <div class="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <CardCanvas message={message} path={path} onPick={setPicked} />
        <div class="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain lg:contents">
          <PartForm
            card={isOld ? { ...card, readOnly: 'The file changed.' } : card}
            message={message}
            path={path}
            onEdit={(edit) => onEdit(addEdit(edits, edit))}
            onPick={setPicked}
          />
          <PartList message={message} path={path} onPick={setPicked} />
        </div>
      </div>
      <div class="pt-3">
        <CardUse card={card} message={message} />
      </div>
    </section>
  );
}
