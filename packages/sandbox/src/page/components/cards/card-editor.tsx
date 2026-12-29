import { IconArrowBackUp, IconArrowForwardUp, IconChevronLeft } from '@tabler/icons-preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

import { Segments } from '#components/segments';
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

const PANELS = [
  { name: 'Edit', value: false },
  { name: 'Parts', value: true },
];

export function CardEditor({ card, draft, onEdit, onSave, onClose }: Readonly<Props>) {
  const section = useRef<HTMLElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const isAdded = useRef(false);
  const [picked, setPicked] = useState('/contents');
  // A narrow screen has room for one of the two.
  const [isListOpen, setIsListOpen] = useState(false);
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
      isAdded.current = made.edit.type === 'add';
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

  function pick(part: string) {
    setPicked(part);
    setIsListOpen(false);
  }

  useLayoutEffect(() => title.current?.focus(), []);

  // A new part is ready to write in. A phone keeps its keyboard away until someone taps.
  useLayoutEffect(() => {
    section.current?.querySelector('form')?.scrollTo({ top: 0 });

    if (isAdded.current && matchMedia('(pointer: fine)').matches) {
      write();
    }

    isAdded.current = false;
  }, [path]);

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
      <div class="flex items-center gap-x-2 py-3 lg:gap-x-3">
        <button
          type="button"
          class="-ms-2 grid size-11 place-items-center rounded-lg text-muted hover:text-ink lg:size-8"
          aria-label="All cards"
          onClick={onClose}
        >
          <IconChevronLeft size={20} aria-hidden="true" />
        </button>
        <h2
          ref={title}
          id="card-title"
          class="min-w-0 truncate text-base font-semibold outline-none"
          tabIndex={-1}
        >
          {card.name}
        </h2>
        <span class="truncate text-xs text-muted max-lg:hidden">cards/{card.file}</span>
        <div class="ms-auto flex shrink-0 items-center gap-2">
          <button
            type="button"
            class="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-soft px-3 text-note disabled:text-muted lg:min-h-8"
            disabled={edits.length === 0}
            aria-keyshortcuts="Control+Z"
            onClick={undo}
          >
            <IconArrowBackUp size={16} aria-hidden="true" />
            <span class={isOld ? '' : 'max-lg:sr-only'}>{isOld ? 'Drop my edits' : 'Undo'}</span>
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
      <div class="flex min-h-0 flex-1 flex-col gap-3 lg:flex-row lg:gap-4">
        <div class="lg:hidden">
          <Segments options={PANELS} value={isListOpen} onChange={setIsListOpen} />
        </div>
        <PartList message={message} path={path} isHidden={!isListOpen} onPick={pick} />
        <CardCanvas message={message} path={path} onPick={pick} onWrite={write} />
        <PartForm
          card={isOld ? { ...card, readOnly: 'The file changed.' } : card}
          message={message}
          path={path}
          isHidden={isListOpen}
          onEdit={(edit) => onEdit(addEdit(edits, edit))}
          onChange={change}
        />
      </div>
      <div class="pt-3">
        <CardUse card={card} message={message} />
      </div>
    </section>
  );
}
