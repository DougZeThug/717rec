import { readEntryNote, writeEntryNote } from '@/utils/historyEntry';

const LEFT_TAB = 'scheduleTab';

/** The Schedule tab the reader left on this entry of the browser history, or null. */
export const readLeftTab = (): string | null => {
  const tab = readEntryNote(LEFT_TAB);
  return typeof tab === 'string' ? tab : null;
};

export const noteLeftTab = (tab: string): void => writeEntryNote(LEFT_TAB, tab);
