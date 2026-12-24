import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { handleQueryError } from '@/hooks/queryErrorToast';
import { __resetScoreReportStatusForTests } from '@/hooks/scoreReportStatus';
import { usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';
import { DatabaseError, ValidationError } from '@/types/errors';

// One stable spy at module scope. A `() => ({ toast: vi.fn() })` factory mints a
// new function per render, which makes call counts unassertable.
const mockToast = vi.fn();
vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
  toast: (...args: unknown[]) => mockToast(...args),
  removeToast: vi.fn(),
}));

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => ({ user: null }) }));

const mockFetchPendingScoresMatches = vi.fn();
vi.mock('@/services/matches/MatchReadService', () => ({
  fetchPendingScoresMatches: (...args: unknown[]) => mockFetchPendingScoresMatches(...args),
}));
const mockCreateScoreSubmission = vi.fn();
vi.mock('@/services/matches/MatchWriteService', () => ({
  createScoreSubmission: (...args: unknown[]) => mockCreateScoreSubmission(...args),
}));

/**
 * Mirrors the production wiring in App.tsx: `retry: 1`, and the failure toast
 * raised from the QueryCache rather than from inside queryFn. `retryDelay: 0`
 * skips react-query's 1s backoff so the test does not have to wait it out.
 */
const createWrapper = (retry: number | boolean) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry, retryDelay: 0, gcTime: 0 } },
    queryCache: new QueryCache({ onError: handleQueryError }),
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

describe('usePendingScoresMatches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // An id, as the real toast hands back: a report's warning is removed by it.
    mockToast.mockReturnValue({ id: 'toast-id' });
    __resetScoreReportStatusForTests();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // Home shows "Pending scores could not load" with Try again in the card's
  // place. A red toast on top said the same thing twice.
  it('raises no toast when the load keeps failing under retry: 1', async () => {
    mockFetchPendingScoresMatches.mockRejectedValue(new Error('boom'));

    const { result } = renderHook(() => usePendingScoresMatches(), {
      wrapper: createWrapper(1),
    });

    // Two attempts: the first and its one retry.
    await waitFor(() => expect(mockFetchPendingScoresMatches).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.failedToLoad).toBe(true));

    expect(mockToast).not.toHaveBeenCalled();
  });

  it('raises no toast when the first attempt fails and the retry succeeds', async () => {
    mockFetchPendingScoresMatches
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce([]);

    const { result } = renderHook(() => usePendingScoresMatches(), {
      wrapper: createWrapper(1),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mockFetchPendingScoresMatches).toHaveBeenCalledTimes(2);

    // The list loaded. Reporting a failure here was the worst of the two cases.
    expect(mockToast).not.toHaveBeenCalled();
    expect(result.current.matches).toEqual([]);
  });

  describe('failedToLoad', () => {
    it('is true when the first load fails', async () => {
      mockFetchPendingScoresMatches.mockRejectedValue(new Error('boom'));

      const { result } = renderHook(() => usePendingScoresMatches(), {
        wrapper: createWrapper(false),
      });

      await waitFor(() => expect(result.current.failedToLoad).toBe(true));
      expect(result.current.matches).toEqual([]);
    });

    it('stays false when a refresh fails after a good load', async () => {
      mockFetchPendingScoresMatches.mockResolvedValueOnce([]).mockRejectedValue(new Error('boom'));

      const { result } = renderHook(() => usePendingScoresMatches(), {
        wrapper: createWrapper(false),
      });
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await result.current.refetch();

      await waitFor(() => expect(mockFetchPendingScoresMatches).toHaveBeenCalledTimes(2));
      expect(result.current.failedToLoad).toBe(false);
    });
  });

  it('maps the rows it loads onto the shape the card renders', async () => {
    mockFetchPendingScoresMatches.mockResolvedValue([
      {
        id: 'm1',
        team1_id: 't1',
        team2_id: 't2',
        team1_name: 'Alpha',
        team2_name: 'Beta',
        team1_logo: null,
        team2_logo: null,
        date: '2026-09-17',
        location: 'Lane 3',
      },
    ]);

    const { result } = renderHook(() => usePendingScoresMatches(), {
      wrapper: createWrapper(false),
    });

    await waitFor(() => expect(result.current.matches).toHaveLength(1));
    expect(result.current.matches[0]).toMatchObject({
      id: 'm1',
      team1_name: 'Alpha',
      team2_name: 'Beta',
      location: 'Lane 3',
    });
    expect(mockToast).not.toHaveBeenCalled();
  });

  // submitScore is typed Promise<boolean> and ScoreSubmissionModal branches on
  // `if (success)`. It used to await mutateAsync with no catch, so a failure
  // rejected instead: the false branch was unreachable and the rejection escaped
  // the form's submit handler as an unhandled promise rejection.
  describe('submitScore', () => {
    const submission = { submitter_name: 'Jane', submitter_team: 'Alpha', message: '2-1' };

    const renderSubmit = () => {
      mockFetchPendingScoresMatches.mockResolvedValue([]);
      return renderHook(() => usePendingScoresMatches(), { wrapper: createWrapper(false) });
    };

    it('resolves true when the report is accepted', async () => {
      mockCreateScoreSubmission.mockImplementation(() => Promise.resolve());
      const { result } = renderSubmit();
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.submitScore('m1', submission)).resolves.toBe(true);
    });

    it('resolves false when the report fails, rather than rejecting', async () => {
      mockCreateScoreSubmission.mockRejectedValue(new Error('boom'));
      const { result } = renderSubmit();
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.submitScore('m1', submission)).resolves.toBe(false);
    });

    it('still tells the reader the report failed, exactly once', async () => {
      mockCreateScoreSubmission.mockRejectedValue(new Error('boom'));
      const { result } = renderSubmit();
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await result.current.submitScore('m1', submission);

      const failures = mockToast.mock.calls.filter(([arg]) => arg?.variant === 'destructive');
      expect(failures).toHaveLength(1);
    });

    // A lost reply: the report may be saved. Never say it failed; say it is
    // unconfirmed and that sending it again keeps one copy.
    it('says the report is unconfirmed when no answer came back', async () => {
      mockCreateScoreSubmission.mockRejectedValue(
        new DatabaseError('Failed to create score submission: Failed to fetch')
      );
      const { result } = renderSubmit();
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await expect(result.current.submitScore('m1', submission)).resolves.toBe(false);

      expect(mockToast).toHaveBeenCalledTimes(1);
      const [shown] = mockToast.mock.calls[0];
      expect(shown.title).toBe('We couldn’t confirm your report arrived');
      expect(shown.description).toContain('keeps one copy');
      expect(JSON.stringify(shown)).not.toMatch(/Couldn't submit/);
    });

    it('keeps the server’s own words when it refused the report', async () => {
      mockCreateScoreSubmission.mockRejectedValue(new ValidationError('Match not found'));
      const { result } = renderSubmit();
      await waitFor(() => expect(result.current.isLoading).toBe(false));

      await result.current.submitScore('m1', submission);

      const [shown] = mockToast.mock.calls[0];
      expect(shown.title).toBe("Couldn't submit score");
      expect(shown.description).toContain('Match not found');
    });
  });
});
