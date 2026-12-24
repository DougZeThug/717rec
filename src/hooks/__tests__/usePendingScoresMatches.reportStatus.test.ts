import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSentReportIds } from '@/hooks/scoreReportStatus';
import { usePendingScoresMatches } from '@/hooks/usePendingScoresMatches';
import { toast, useToast } from '@/hooks/useToast';

/**
 * One report, one status. A player taps Submit Report on a weak signal: the
 * first reply is lost ("We couldn’t confirm your report arrived"), then a
 * second tap gets through. The reader must see "Score sent" alone, not next to
 * the old warning.
 *
 * The real toast store and the real createScoreSubmission run here. Only the
 * network answer (supabase.functions.invoke) is made up. There is no Toaster,
 * so nothing closes a toast on a timer: what is left is what the code left.
 */

const auth = vi.hoisted(() => ({ user: undefined as { id: string } | undefined }));
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => auth }));

const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: (...args: unknown[]) => mockInvoke(...args) } },
}));
vi.mock('@/services/matches/MatchReadService', () => ({
  fetchPendingScoresMatches: () => Promise.resolve([]),
}));

const WARNING = 'We couldn’t confirm your report arrived';
const REFUSED = "Couldn't submit score";
const SENT = 'Score sent';

/** What submit-score-report can answer, as supabase.functions.invoke hands it back. */
const answers = {
  /** No reply reached the phone (connection reset). */
  lost: () => ({
    data: null,
    error: {
      name: 'FunctionsFetchError',
      message: 'Failed to send a request to the Edge Function',
      context: new TypeError('Failed to fetch'),
    },
  }),
  saved: () => ({ data: { success: true }, error: null }),
  /** The server already had this report and kept one copy. */
  duplicate: () => ({ data: { success: true, duplicate: true }, error: null }),
  /** The server refused it and said why. */
  matchNotFound: () => ({
    data: null,
    error: {
      name: 'FunctionsHttpError',
      message: 'Edge Function returned a non-2xx status code',
      context: {
        status: 404,
        clone: () => ({
          json: () => Promise.resolve({ error: 'Match not found' }),
          text: () => Promise.resolve('{"error":"Match not found"}'),
        }),
      },
    },
  }),
};

type Answer = ReturnType<(typeof answers)[keyof typeof answers]>;

const report = { submitter_name: 'Pat', submitter_team: 'Alpha', message: 'Alpha won 2-1' };

// The attempts of each match live in module state that outlasts a test, so
// every test reports its own matches.
let matchCount = 0;
const newMatchId = () => {
  matchCount += 1;
  return `report-status-match-${matchCount}`;
};

let queryClient: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(QueryClientProvider, { client: queryClient }, children);

/** One place on Home that can send a report (the hook is mounted three times there). */
const renderReporter = () => renderHook(() => usePendingScoresMatches(), { wrapper });

/** Reads the toast store the way the Toaster does. */
const renderToasts = () => {
  const { result } = renderHook(() => useToast());
  return {
    titles: () => result.current.toasts.map((shown) => shown.title),
    all: () => result.current.toasts,
  };
};

/** A reply that stays on its way until the test lets it arrive. */
const holdReply = () => {
  let release: (answer: Answer) => void = () => undefined;
  mockInvoke.mockImplementationOnce(
    () =>
      new Promise<Answer>((resolve) => {
        release = resolve;
      })
  );
  return (answer: Answer) => release(answer);
};

/** The request id of each report sent so far, read from the address. */
const sentIds = () =>
  mockInvoke.mock.calls.map(([name]) =>
    new URLSearchParams(String(name).split('?')[1]).get('request_id')
  );

describe('usePendingScoresMatches: one status per score report', () => {
  beforeEach(() => {
    auth.user = undefined;
    mockInvoke.mockReset();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
    });
    // The hook logs every failure; that noise is expected here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    // The toast store is shared by every test. Close and clear what is left.
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast());
    act(() => {
      result.current.dismiss();
      vi.runAllTimers();
    });
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('a lost reply, then a retry that is saved: only "Score sent" is left', async () => {
    const matchId = newMatchId();
    const toasts = renderToasts();
    const { result } = renderReporter();

    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(matchId, report));
    expect(toasts.titles()).toEqual([WARNING]);

    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => result.current.submitScore(matchId, report));
    expect(toasts.titles()).toEqual([SENT]);
  });

  it('a lost reply, then the server says it already had the report: only "Score sent" is left', async () => {
    const matchId = newMatchId();
    const toasts = renderToasts();
    const { result } = renderReporter();

    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(matchId, report));

    mockInvoke.mockResolvedValueOnce(answers.duplicate());
    const accepted = await act(() => result.current.submitScore(matchId, report));
    expect(accepted).toBe(true);
    expect(toasts.titles()).toEqual([SENT]);
    expect(toasts.all()[0].description).toBe(
      'Your score report has been submitted for admin review.'
    );
  });

  it('an old attempt that fails after a newer one was saved shows nothing', async () => {
    const matchId = newMatchId();
    const toasts = renderToasts();

    // Attempt A is still on its way when the sheet closes and opens again.
    const releaseA = holdReply();
    const first = renderReporter();
    let attemptA: Promise<boolean> = Promise.resolve(true);
    act(() => {
      attemptA = first.result.current.submitScore(matchId, report);
    });
    first.unmount();

    const second = renderReporter();
    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => second.result.current.submitScore(matchId, report));
    expect(toasts.titles()).toEqual([SENT]);

    // A's reply is lost after all. B already got through, so say nothing.
    releaseA(answers.lost());
    await act(async () => {
      await attemptA;
    });
    expect(toasts.titles()).toEqual([SENT]);
  });

  it('an old attempt that is saved leaves the newer attempt’s warning showing', async () => {
    const matchId = newMatchId();
    const toasts = renderToasts();

    const releaseA = holdReply();
    const first = renderReporter();
    let attemptA: Promise<boolean> = Promise.resolve(false);
    act(() => {
      attemptA = first.result.current.submitScore(matchId, report);
    });
    first.unmount();

    // Attempt B is newer, and its reply is lost.
    const second = renderReporter();
    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => second.result.current.submitScore(matchId, report));
    expect(toasts.titles()).toEqual([WARNING]);

    // The rule: a success only clears a warning from the same or an older
    // attempt. B's own answer is still unknown, so its warning stays.
    releaseA(answers.saved());
    await act(async () => {
      await attemptA;
    });
    expect(toasts.titles()).toEqual([SENT, WARNING]);
  });

  it('a success on one match leaves other toasts and another match’s warning alone', async () => {
    const matchId = newMatchId();
    const otherMatchId = newMatchId();
    const toasts = renderToasts();
    const { result } = renderReporter();

    act(() => {
      toast({ title: 'Unrelated news' });
    });

    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(otherMatchId, report));
    const otherWarningId = toasts.all()[0].id;

    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(matchId, report));
    expect(toasts.titles()).toEqual([WARNING, WARNING, 'Unrelated news']);

    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => result.current.submitScore(matchId, report));

    expect(toasts.titles()).toEqual([SENT, WARNING, 'Unrelated news']);
    // The warning left is the other match's.
    expect(toasts.all()[1].id).toBe(otherWarningId);
  });

  // Today's rule: the receipt is per match, not per report. A different
  // report on the same match (Pat corrects the score) is just a newer attempt.
  it('a different report on the same match: the newest attempt’s answer is shown', async () => {
    const matchId = newMatchId();
    const toasts = renderToasts();
    const { result } = renderReporter();
    const corrected = { ...report, message: 'Alpha won 2-0' };

    // The first report's reply is lost, and a second tap is still on its way.
    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(matchId, report));
    const releaseRetry = holdReply();
    let retry: Promise<boolean> = Promise.resolve(false);
    act(() => {
      retry = result.current.submitScore(matchId, report);
    });

    // The corrected report is newer and is saved: the old warning goes.
    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => result.current.submitScore(matchId, corrected));
    expect(toasts.titles()).toEqual([SENT]);

    // The older tap's reply is lost after all. It does not bring a warning back.
    releaseRetry(answers.lost());
    await act(async () => {
      await retry;
    });
    expect(toasts.titles()).toEqual([SENT]);
  });

  it('a lost reply, then a refusal: only the refusal is left, in the server’s words', async () => {
    const matchId = newMatchId();
    const toasts = renderToasts();
    const { result } = renderReporter();

    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(matchId, report));

    mockInvoke.mockResolvedValueOnce(answers.matchNotFound());
    const accepted = await act(() => result.current.submitScore(matchId, report));
    expect(accepted).toBe(false);

    expect(toasts.titles()).toEqual([REFUSED]);
    expect(toasts.all()[0].description).toContain('Match not found');
  });

  // The phone is shared: the answer may come when another reader is signed in.
  it('marks the match for the reader who sent the report, not the one signed in when it is saved', async () => {
    const matchId = newMatchId();
    /** A signed-out reader has no user id. */
    const visitor: string | undefined = undefined;
    const sentBy = (id: string | undefined) => renderHook(() => useSentReportIds(id)).result;
    const [marksA, marksB, marksVisitor] = [sentBy('user-a'), sentBy('user-b'), sentBy(visitor)];

    auth.user = { id: 'user-a' };
    const { result, rerender } = renderReporter();
    const release = holdReply();
    let attempt: Promise<boolean> = Promise.resolve(false);
    act(() => {
      attempt = result.current.submitScore(matchId, report);
    });
    await waitFor(() => expect(mockInvoke).toHaveBeenCalled());
    auth.user = { id: 'user-b' };
    rerender();
    release(answers.saved());
    await act(async () => {
      await attempt;
    });

    expect(marksA.current.has(matchId)).toBe(true);
    expect(marksB.current.has(matchId)).toBe(false);
    expect(marksVisitor.current.has(matchId)).toBe(false);
  });

  // The server keeps one copy per request id, so a retry must send the same one.
  it('a retry after a lost reply sends the same request id, and the next report a new one', async () => {
    const matchId = newMatchId();
    const { result } = renderReporter();

    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(matchId, report));
    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => result.current.submitScore(matchId, report));
    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => result.current.submitScore(matchId, report));

    const [first, retry, next] = sentIds();
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(retry).toBe(first);
    expect(next).toMatch(/^[0-9a-f-]{36}$/);
    expect(next).not.toBe(first);
  });

  it('a late success of an older report leaves the newer report’s request id in place', async () => {
    const matchId = newMatchId();
    const { result } = renderReporter();

    // A is on its way. B, a second tap, sends the same id and is saved.
    const releaseA = holdReply();
    let attemptA: Promise<boolean> = Promise.resolve(false);
    act(() => {
      attemptA = result.current.submitScore(matchId, report);
    });
    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => result.current.submitScore(matchId, report));

    // C is a new report with a new id, and its reply is lost.
    mockInvoke.mockResolvedValueOnce(answers.lost());
    await act(() => result.current.submitScore(matchId, report));

    // A's own answer arrives only now. C's retry must still send C's id.
    releaseA(answers.duplicate());
    await act(async () => {
      await attemptA;
    });
    mockInvoke.mockResolvedValueOnce(answers.saved());
    await act(() => result.current.submitScore(matchId, report));

    const [idA, idB, idC, retryC] = sentIds();
    expect(idB).toBe(idA);
    expect(idC).not.toBe(idA);
    expect(retryC).toBe(idC);
  });
});
