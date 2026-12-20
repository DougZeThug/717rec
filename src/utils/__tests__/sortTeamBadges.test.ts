import { describe, expect, it } from 'vitest';

import type { BadgeType, TeamBadgeEvent } from '@/types/badges';

import { sortTeamBadges } from '../sortTeamBadges';

const badge = (
  id: string,
  badge_type: BadgeType,
  season_start_date: string | null,
  awarded_at: string
): TeamBadgeEvent => ({
  id,
  team_id: 'team-1',
  badge_type,
  season_id: season_start_date ? `season-${season_start_date}` : null,
  season_start_date,
  awarded_at,
  metadata: {},
  is_active: true,
  created_at: awarded_at,
});

const ids = (badges: TeamBadgeEvent[]) => badges.map((b) => b.id);

describe('sortTeamBadges', () => {
  // A Spring 2025 title re-awarded in December 2026 used to jump to the front
  // of the case. Its season still says Spring 2025.
  it('orders seals by season, not by when the badge was (re)awarded', () => {
    const sorted = sortTeamBadges([
      badge('spring-2025-reawarded', 'competitive_champion', '2025-04-24', '2026-12-10T12:00:00Z'),
      badge('fall-2026', 'competitive_champion', '2026-10-01', '2026-12-02T18:44:27Z'),
      badge('winter-2026', 'competitive_champion', '2026-01-08', '2026-02-27T10:00:00Z'),
    ]);

    expect(ids(sorted)).toEqual(['fall-2026', 'winter-2026', 'spring-2025-reawarded']);
  });

  it('keeps championship seals ahead of every other badge, as before', () => {
    const sorted = sortTeamBadges([
      badge('hot-streak-new', 'hot_streak', '2026-10-01', '2026-11-01T00:00:00Z'),
      badge('old-title', 'intermediate_champion', '2025-04-24', '2025-06-06T00:00:00Z'),
      badge('runner-up', 'competitive_runner_up', '2026-01-08', '2026-02-27T00:00:00Z'),
    ]);

    expect(ids(sorted)).toEqual(['runner-up', 'old-title', 'hot-streak-new']);
  });

  it('falls back to the award time for a badge with no season', () => {
    const sorted = sortTeamBadges([
      badge('season-2025', 'broom_crew', '2025-06-12', '2025-08-01T00:00:00Z'),
      badge('no-season-2026', 'broom_crew', null, '2026-05-01T00:00:00Z'),
      badge('no-season-2024', 'broom_crew', null, '2024-05-01T00:00:00Z'),
    ]);

    expect(ids(sorted)).toEqual(['no-season-2026', 'season-2025', 'no-season-2024']);
  });

  it('breaks a same-season tie by the newer award, then by id, so loads agree', () => {
    const sorted = sortTeamBadges([
      badge('b', 'hot_streak', '2026-10-01', '2026-11-01T00:00:00Z'),
      badge('a', 'cold_streak', '2026-10-01', '2026-11-01T00:00:00Z'),
      badge('newer', 'bully', '2026-10-01', '2026-11-20T00:00:00Z'),
    ]);

    expect(ids(sorted)).toEqual(['newer', 'a', 'b']);
  });

  it('puts a badge whose date cannot be read last among its kind', () => {
    const sorted = sortTeamBadges([
      badge('unreadable', 'hot_streak', 'not a date', '2026-11-01T00:00:00Z'),
      badge('dated', 'hot_streak', '2024-10-01', '2024-11-01T00:00:00Z'),
    ]);

    expect(ids(sorted)).toEqual(['dated', 'unreadable']);
  });

  it('returns a new array and leaves the input alone', () => {
    const input = [
      badge('old', 'competitive_champion', '2025-04-24', '2025-06-06T00:00:00Z'),
      badge('new', 'competitive_champion', '2026-10-01', '2026-12-02T00:00:00Z'),
    ];
    const sorted = sortTeamBadges(input);

    expect(sorted).not.toBe(input);
    expect(ids(input)).toEqual(['old', 'new']);
  });
});
