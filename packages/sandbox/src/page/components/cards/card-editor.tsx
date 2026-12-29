import { IconArrowBackUp, IconArrowForwardUp, IconChevronLeft } from '@tabler/icons-preact';
import { useRef, useState } from 'preact/hooks';

import { type Draft, drawDraft } from '#page/hooks/useDrafts';
import { useKeys } from '#page/hooks/useKeys';
import { addEdit, type Change, listRows, movePart, removePart } from '#page/parts';
import { type Card, type CardMessage, type Edit, readPart, splitPath } from '#shared/card';

import { CardCanvas } from './card-canvas';
import { CardStatus } from './card-status';
import { CardUse } from './card-use';
import { PartForm } from './part-form';
import { PartList } from './part-list';

type Props = {
  card: Card & { message: CardMessage };
  draft?: Draft;
  onEdit: (edits: Edit[], undone?: Edit[]) => void;
  onSave: (edits: Edit[]) => Promise<void>;
  onClose: () => void;
};

export function CardEditor({ card, draft, onEdit, onSave, onClose }: Readonly<Props>) {
  const section = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState('/contents');
  const { edits, isOld, drawn: message } = drawDraft(card, card.message, draft);
  // An undo can take the picked part away.
  const path = readPart(message, picked) ? picked : '/contents';

  const undone = draft?.undone ?? [];
  const canEdit = !card.readOnly && !isOld;

  // Shows the part that an edit changes.
  const showEdit = ({ type, path: target }: Edit) =>
    setPicked(type === 'set' ? splitPath(target).parent : target);

  function undo() {
    const last = edits.at(-1);

    if (last) {
      onEdit(isOld ? [] : edits.slice(0, -1), isOld ? [] : [...undone, last]);
      showEdit(last);
    }
  }

  function redo() {
    const next = undone.at(-1);

    if (next && canEdit) {
      onEdit([...edits, next], undone.slice(0, -1));
      showEdit(next);
    }
  }

  function save() {
    if (edits.length > 0 && !isOld) {
      void onSave(edits);
    }
  }

  function change(made?: Change) {
    if (made && canEdit) {
      onEdit(addEdit(edits, made.edit));
      setPicked(made.path);
    }
  }

  function step(by: 1 | -1) {
    const rows = listRows(message);
    const row = rows[rows.findIndex((item) => item.path === path) + by];

    if (row) {
      setPicked(row.path);
    }
  }

  // The part around the picked one.
  function leave() {
    const { parent, key } = splitPath(path);
    setPicked((/^\d+$/.test(key) ? splitPath(parent).parent : parent) || '/contents');
  }

  function write() {
    const field = section.current
      ?.querySelector('form label')
      ?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
    field?.focus();
    field?.select();
  }

  useKeys({
    'mod+s': save,
    'mod+z': undo,
    'mod+shift+z': redo,
    'mod+y': redo,
    escape: leave,
    delete: () => change(removePart(message, path)),
    backspace: () => change(removePart(message, path)),
    arrowup: () => step(-1),
    arrowdown: () => step(1),
    'alt+arrowup': () => change(movePart(message, path, -1)),
    'alt+arrowdown': () => change(movePart(message, path, 1)),
  });

  return (
    <section
      ref={section}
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
            aria-keyshortcuts="Control+Z"
            onClick={undo}
          >
            <IconArrowBackUp size={16} aria-hidden="true" />
            {isOld ? 'Drop my edits' : 'Undo'}
          </button>
          <button
            type="button"
            class="grid size-11 place-items-center rounded-lg bg-soft disabled:text-muted lg:size-8"
            disabled={undone.length === 0 || !canEdit}
            aria-label="Redo"
            aria-keyshortcuts="Control+Shift+Z"
            onClick={redo}
          >
            <IconArrowForwardUp size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="min-h-11 rounded-lg bg-ink px-4 text-note font-semibold text-panel disabled:bg-soft disabled:text-muted lg:min-h-8"
            disabled={edits.length === 0 || isOld}
            aria-keyshortcuts="Control+S"
            onClick={save}
          >
            Save
          </button>
        </div>
      </div>
      <CardStatus card={card} message={message} draft={draft} isOld={isOld} />
      <div class="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        <CardCanvas message={message} path={path} onPick={setPicked} onWrite={write} />
        <div class="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain lg:contents">
          <PartForm
            card={isOld ? { ...card, readOnly: 'The file changed.' } : card}
            message={message}
            path={path}
            onEdit={(edit) => onEdit(addEdit(edits, edit))}
            onChange={change}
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
