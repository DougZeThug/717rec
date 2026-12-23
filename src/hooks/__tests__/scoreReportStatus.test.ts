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

  it('adds a match only when its report arrived, and tells every reader', () => {
    const { result } = renderHook(() => useSentReportIds());
    const before = result.current;

    act(() => showScoreReportProblem('m1', startScoreReport('m1'), { title: 'Not confirmed' }));
    expect(result.current).toBe(before);

    act(() => showScoreReportSent('m1', startScoreReport('m1'), { title: 'Score sent' }));
    // A new set each time, so React sees the change.
    expect(result.current).not.toBe(before);
    expect([...result.current]).toEqual(['m1']);
    expect(before.size).toBe(0);
  });

  it('keeps the mark when a later correction fails', () => {
    const { result } = renderHook(() => useSentReportIds());
    act(() => showScoreReportSent('m1', startScoreReport('m1'), { title: 'Score sent' }));

    act(() => showScoreReportProblem('m1', startScoreReport('m1'), { title: 'Refused' }));

    expect(result.current.has('m1')).toBe(true);
  });
});
