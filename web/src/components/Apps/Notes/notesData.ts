import { fetchNui } from '../../../utils/fetchNui';
import { isEnvBrowser } from '../../../utils/misc';

export const NOTES_LIMIT = 100;
export const NOTE_TITLE_LIMIT = 120;
export const NOTE_BODY_LIMIT = 4000;

export type Note = { id: number; title: string; body: string; updatedAt: number };
export type NoteDraft = Pick<Note, 'title' | 'body'>;

const PREVIEW_KEY = 'sy-smartphone:notes';

function isNote(value: unknown): value is Note {
  return (
    !!value &&
    typeof value === 'object' &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    'title' in value &&
    typeof value.title === 'string' &&
    'body' in value &&
    typeof value.body === 'string' &&
    'updatedAt' in value &&
    typeof value.updatedAt === 'number' &&
    Number.isFinite(new Date(value.updatedAt).getTime())
  );
}

function parseList(value: unknown): Note[] {
  if (Array.isArray(value) && value.every(isNote)) return value;
  if (value && typeof value === 'object' && Object.keys(value).length === 0) return [];
  throw new Error('Invalid notes list');
}

function previewNotes() {
  return parseList(JSON.parse(localStorage.getItem(PREVIEW_KEY) ?? '[]'));
}

export async function loadNotes(): Promise<Note[]> {
  const mock = isEnvBrowser() ? { ok: true, notes: previewNotes() } : undefined;
  const result = await fetchNui<{ ok?: boolean; notes?: unknown }>('notes:list', {}, mock);
  if (result?.ok !== true) throw new Error('Could not load notes');
  return parseList(result.notes);
}

export async function saveNote(draft: NoteDraft, id?: number): Promise<Note> {
  if (isEnvBrowser()) {
    const notes = previewNotes();
    if (id === undefined && notes.length >= NOTES_LIMIT) throw new Error('Too many notes');
    const note = {
      ...draft,
      id: id ?? Math.max(0, ...notes.map((entry) => entry.id)) + 1,
      updatedAt: Date.now(),
    };
    localStorage.setItem(
      PREVIEW_KEY,
      JSON.stringify([note, ...notes.filter((entry) => entry.id !== note.id)])
    );
    return note;
  }

  const result = await fetchNui<{ ok?: boolean; note?: unknown }>('notes:save', { ...draft, id });
  if (result?.ok !== true || !isNote(result.note)) throw new Error('Could not save note');
  return result.note;
}

export async function deleteNote(id: number): Promise<void> {
  if (isEnvBrowser()) {
    localStorage.setItem(
      PREVIEW_KEY,
      JSON.stringify(previewNotes().filter((entry) => entry.id !== id))
    );
    return;
  }

  const result = await fetchNui<{ ok?: boolean }>('notes:delete', { id });
  if (result?.ok !== true) throw new Error('Could not delete note');
}

/** SDrops a copy of the note to a nearby player. */
export function shareNote(id: number, targetServerId: number) {
  return fetchNui<{ ok?: boolean }>('notes:share', { id, targetServerId }, { ok: true });
}
