/**
 * Small notes on the browser's own history entry: what the reader left on a
 * page. They live beside the router's data, so they add no entry and go away
 * with the entry. Unlike memory, they are still there after a reload.
 *
 * A navigation that replaces the entry drops them: write them again then.
 */
const readState = (): Record<string, unknown> => {
  const state: unknown = window.history.state;
  return typeof state === 'object' && state !== null ? { ...state } : {};
};

export const readEntryNote = (name: string): unknown => readState()[name];

export const writeEntryNote = (name: string, value: unknown): void => {
  try {
    window.history.replaceState({ ...readState(), [name]: value }, '');
  } catch {
    // The browser refuses too many writes in a row: the note is only a help.
  }
};
