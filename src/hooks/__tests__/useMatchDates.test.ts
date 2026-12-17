import { renderHook } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Match } from '@/types';

import { useMatchDates } from '../useMatchDates';

// The date strip's dots sit on league nights (America/New_York) for every
// viewer. Node reads process.env.TZ again whenever it changes.
const ZONES = ['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'];

const game = (id: string, date?: string): Match => ({
  id,
  team1Id: 't1',
  team2Id: 't2',
  date,
  iscompleted: false,
});

const MATCHES = [
  // 6:30 PM and 9:00 PM Eastern on Thu 17 Dec 2026 (EST).
  game('early', '2026-12-17T23:30:00.000Z'),
  game('late', '2026-12-18T02:00:00.000Z'),
  // 9:00 PM Eastern on Thu 12 Mar 2026, the first EDT week.
  game('edt', '2026-03-13T01:00:00.000Z'),
  // 9:00 PM Eastern on Thu 5 Nov 2026, the first EST week.
  game('est', '2026-11-06T02:00:00.000Z'),
  game('no-date'),
  game('bad', 'not-a-date'),
];

describe.each(ZONES)('useMatchDates on a device in %s', (zone) => {
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = zone;
  });
  afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it('keys every match by its Thursday league night', () => {
    const { result } = renderHook(() => useMatchDates(MATCHES));

    expect([...result.current].sort()).toEqual(['2026-03-12', '2026-11-05', '2026-12-17']);
  });

  it('gives an empty set while matches load', () => {
    const { result } = renderHook(() => useMatchDates(undefined));

    expect(result.current.size).toBe(0);
  });
});
