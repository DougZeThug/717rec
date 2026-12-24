import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  __resetScoreReportStatusForTests,
  reportRequestId,
  settleReportRequestId,
  showScoreReportProblem,
  showScoreReportSent,
  startScoreReport,
  useSentReportIds,
} from '@/hooks/scoreReportStatus';

describe('the request id held for a match', () => {
  beforeEach(() => __resetScoreReportStatusForTests());

  it('is a uuid, and stays the same until it is settled', () => {
    const id = reportRequestId('m1');
    expect(id).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(reportRequestId('m1')).toBe(id);

    settleReportRequestId('m1', id);
    expect(reportRequestId('m1')).not.toBe(id);
  });

  it('is separate for each match', () => {
    const first = reportRequestId('m1');
    const second = reportRequestId('m2');
    expect(second).not.toBe(first);

    settleReportRequestId('m1', first);
    expect(reportRequestId('m2')).toBe(second);
  });

  it('is not dropped by an older id', () => {
    const older = reportRequestId('m1');
    settleReportRequestId('m1', older);
    const newer = reportRequestId('m1');

    settleReportRequestId('m1', older);
    expect(reportRequestId('m1')).toBe(newer);
  });
});

describe('the matches a report was sent for', () => {
  beforeEach(() => __resetScoreReportStatusForTests());

  const send = (matchId: string, readerId: string | undefined) =>
    act(() =>
      showScoreReportSent(matchId, startScoreReport(matchId), { title: 'Score sent' }, readerId)
    );

  it('adds a match only when its report arrived, and tells every place that shows it', () => {
    const { result } = renderHook(() => useSentReportIds('user-a'));
    const other = renderHook(() => useSentReportIds('user-a'));
    const before = result.current;

    act(() => showScoreReportProblem('m1', startScoreReport('m1'), { title: 'Not confirmed' }));
    expect(result.current).toBe(before);

    send('m1', 'user-a');
    // A new set each time, so React sees the change.
    expect(result.current).not.toBe(before);
    expect([...result.current]).toEqual(['m1']);
    expect(other.result.current).toBe(result.current);
    expect(before.size).toBe(0);
  });

  it('keeps the mark when a later correction fails', () => {
    const { result } = renderHook(() => useSentReportIds('user-a'));
    send('m1', 'user-a');

    act(() => showScoreReportProblem('m1', startScoreReport('m1'), { title: 'Refused' }));

    expect(result.current.has('m1')).toBe(true);
  });

  /** A signed-out reader has no user id. */
  const visitor: string | undefined = undefined;

  // One phone, one page, no reload: A signs out and B signs in.
  it('shows a mark only to the reader who sent it, and again when they come back', () => {
    const { result, rerender } = renderHook(({ reader }) => useSentReportIds(reader), {
      initialProps: { reader: 'user-a' as string | undefined },
    });
    send('m1', 'user-a');
    expect([...result.current]).toEqual(['m1']);

    rerender({ reader: visitor });
    expect([...result.current]).toEqual([]);
    send('m2', visitor);
    expect([...result.current]).toEqual(['m2']);

    rerender({ reader: 'user-b' });
    expect([...result.current]).toEqual([]);

    rerender({ reader: 'user-a' });
    expect([...result.current]).toEqual(['m1']);
  });
});
