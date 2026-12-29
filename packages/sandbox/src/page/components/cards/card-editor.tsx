import { IconArrowBackUp, IconChevronLeft } from '@tabler/icons-preact';
import { useState } from 'preact/hooks';

import type { Draft } from '#page/hooks/useDrafts';
import { addEdit } from '#page/parts';
import {
  applyEdits,
  type Card,
  type CardMessage,
  type Edit,
  listNames,
  readPart,
  splitPath,
} from '#shared/card';

import { CardCanvas } from './card-canvas';
import { PartForm } from './part-form';
import { PartList } from './part-list';

type Props = {
  card: Card & { message: CardMessage };
  draft?: Draft;
  onEdit: (edits: Edit[]) => void;
  onSave: (edits: Edit[]) => Promise<void>;
  onClose: () => void;
};

// What the person must know about the card now. The first one is the most important.
function readNotice({ readOnly, problems = [] }: Card, isOld: boolean, draft?: Draft) {
  if (isOld) {
    return 'The file changed after you started, so the page shows the file.';
  }

  return (
    draft?.error ??
    (readOnly && `You can only look at this card. ${readOnly}`) ??
    (problems.length > 0 ? `LINE refuses this card. ${problems.join('. ')}` : undefined)
  );
}

export function CardEditor({ card, draft, onEdit, onSave, onClose }: Readonly<Props>) {
  const [picked, setPicked] = useState('/contents');
  const edits = draft?.edits ?? [];
  const isOld = edits.length > 0 && draft?.version !== card.version;
  const message = isOld ? card.message : applyEdits(card.message, edits);
  // An undo can take the picked part away.
  const path = readPart(message, picked) ? picked : '/contents';
  const notice = readNotice(card, isOld, draft);
  const given = listNames(card.message);
  const added = listNames(message).filter((name) => !given.includes(name));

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
      <output class="pb-3 text-note wrap-anywhere text-error empty:hidden">{notice}</output>
      <output class="pb-3 text-note wrap-anywhere text-muted empty:hidden">
        {added.length > 0 &&
          `Save adds ${added.join(', ')} to ${card.name}. Your bot must then give it, such as ${card.name}({ ${added.join(', ')} }).`}
      </output>
      <div class="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <CardCanvas message={message} path={path} onPick={setPicked} />
        <div class="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain lg:contents">
          <PartForm
            card={isOld ? { ...card, readOnly: notice } : card}
            message={message}
            path={path}
            onEdit={(edit) => onEdit(addEdit(edits, edit))}
            onPick={setPicked}
          />
          <PartList message={message} path={path} onPick={setPicked} />
        </div>
      </div>
    </section>
  );
}
