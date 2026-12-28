import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const book = vi.fn();
const recap = vi.fn();
const pick = vi.fn();
vi.mock('@/hooks/history/useRecordBookSource', () => ({ useRecordBookSource: () => book() }));
vi.mock('@/hooks/useRecapEditions', () => ({ usePublishedRecapEdition: () => recap() }));
vi.mock('@/utils/history/stakesSplit', () => ({
  pickStakesSplit: (...args: unknown[]) => pick(...args),
}));

import { useInsightsLead } from '../useInsightsLead';

const source = {
  seasons: [
    { id: 'old', isActive: false, playoffsActive: false },
    { id: 'now', isActive: false, playoffsActive: true },
  ],
};
const done = (data: unknown) => ({
  data,
  isLoading: false,
  failureCount: 0,
  errorUpdateCount: 0,
});
const edition = (seasonId: string) =>
  done({ facts: { seasonId }, version: { headline: 'Owls take it' } });
const IDS = ['a', 'b'];
const run = () => renderHook(() => useInsightsLead(IDS)).result.current;

beforeEach(() => {
  pick.mockReturnValue('the split');
  book.mockReturnValue(done(source));
  recap.mockReturnValue(edition('now'));
});

describe('useInsightsLead', () => {
  it("passes this season's teams and its published headline, also in the playoffs", () => {
    expect(run()).toEqual({ split: 'the split', isLoading: false });
    expect(pick).toHaveBeenCalledWith(source, new Set(IDS), 'Owls take it');
  });

  it("does not use last season's headline", () => {
    recap.mockReturnValue(edition('old'));
    run();
    expect(pick).toHaveBeenCalledWith(source, new Set(IDS), null);
  });

  it('holds the page for the first try only', () => {
    const loading = { data: undefined, isLoading: true, failureCount: 0, errorUpdateCount: 0 };
    book.mockReturnValue(loading);
    expect(run()).toEqual({ split: null, isLoading: true });
    book.mockReturnValue({ ...loading, failureCount: 1 });
    expect(run()).toEqual({ split: null, isLoading: false });
    // It failed before, and the reader came back to the tab: a new first try.
    book.mockReturnValue({ ...loading, errorUpdateCount: 1 });
    expect(run()).toEqual({ split: null, isLoading: false });
  });

  it('still has a story when the published recap did not load', () => {
    recap.mockReturnValue({ data: undefined, isLoading: true, failureCount: 1 });
    expect(run()).toEqual({ split: 'the split', isLoading: false });
  });
});
