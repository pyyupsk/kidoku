export type Note = { value: unknown; until: number };

export type NoteStore = {
  readNote(name: string): Promise<unknown>;
  writeNote(name: string, note: Note | null): Promise<void>;
};

function toNote(value: unknown, minutes: number): Note {
  if (!Number.isFinite(minutes)) {
    throw new RangeError('kidoku: `minutes` must be a finite number.');
  }

  // The copy throws here, in the handler, when storage cannot keep the value.
  return { value: structuredClone(value), until: Date.now() + minutes * 60_000 };
}

export function readValue(note: Note | null | undefined) {
  return note && note.until > Date.now() ? note.value : undefined;
}

export function createChat(id: string, store: NoteStore) {
  return {
    id,
    get: async <T>(name: string) => (await store.readNote(name)) as T | undefined,
    set: async (name: string, value: unknown, { minutes }: { minutes: number }) =>
      store.writeNote(name, toNote(value, minutes)),
    delete: async (name: string) => store.writeNote(name, null),
  };
}
