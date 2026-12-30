import { useQueryClient } from '@tanstack/react-query';

/**
 * True when this visit has already read the league's stored results
 * (useRecordBookSource). It only looks: it can never start that read, about
 * 0.8 MB, and it brings none of its code.
 */
export const useHasRecordBook = (): boolean =>
  useQueryClient().getQueryData(['record-book']) !== undefined;
