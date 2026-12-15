import { describe, expect, it } from 'vitest';

import { leagueNightKey as sharedLeagueNightKey } from '@/utils/leagueNight';

import { formatLeagueNight, leagueNightKey, localDateKey } from '../leagueNight';

describe('leagueNightKey re-export', () => {
  // The key moved to utils so the home card can share it; the admin screens
  // still import it from here.
  it('is the same function as the shared one', () => {
    expect(leagueNightKey).toBe(sharedLeagueNightKey);
  });
});

describe('formatLeagueNight', () => {
  it('writes a key the way the cards and the picker show it', () => {
    expect(formatLeagueNight('2026-07-31')).toBe('FRI 07.31.26');
    expect(formatLeagueNight('2026-01-05')).toBe('MON 01.05.26');
  });
});

describe('localDateKey', () => {
  it('matches the key shape, so a default night lines up with the options', () => {
    expect(localDateKey(new Date(2026, 6, 31))).toBe('2026-07-31');
  });
});
