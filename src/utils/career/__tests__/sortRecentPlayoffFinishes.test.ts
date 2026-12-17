import { describe, expect, it } from 'vitest';

import {
  RECENT_PLAYOFF_FINISHES_LIMIT,
  selectRecentPlayoffFinishes,
  sortRecentPlayoffFinishes,
} from '../sortRecentPlayoffFinishes';
import type { PlayoffFinish } from '../types';

const finish = (
  rank: number,
  season_name: string,
  season_start_date: string | null | undefined,
  division_name = 'Competitive'
): PlayoffFinish => ({ rank, season_name, division_name, season_start_date });

const labels = (list: PlayoffFinish[]) => list.map((f) => `#${f.rank} ${f.season_name}`);

describe('sortRecentPlayoffFinishes', () => {
  it('puts the newest season first across several years, not best rank first', () => {
    // Rank order (as computeAllTeamsTotals returns it): the title from 2023 first.
    const input = [
      finish(1, 'Fall 2023', '2023-09-05'),
      finish(2, 'Spring 2026', '2026-03-10'),
      finish(3, 'Spring 2025', '2025-03-11'),
    ];

    expect(labels(sortRecentPlayoffFinishes(input))).toEqual([
      '#2 Spring 2026',
      '#3 Spring 2025',
      '#1 Fall 2023',
    ]);
  });

  it('orders two seasons in one year by start date, not by name', () => {
    const input = [
      finish(1, 'Summer 1 2026', '2026-05-04'),
      finish(4, 'Summer 2 2026', '2026-07-13'),
    ];

    expect(labels(sortRecentPlayoffFinishes(input))).toEqual([
      '#4 Summer 2 2026',
      '#1 Summer 1 2026',
    ]);
  });

  it('does not use letter order of season names as the main order', () => {
    // By letter, "Fall 2024" < "Spring 2024" < "Summer 1 2025". By date it is the reverse.
    const input = [
      finish(2, 'Fall 2024', '2024-09-03'),
      finish(2, 'Spring 2024', '2024-03-04'),
      finish(2, 'Summer 1 2025', '2025-05-05'),
    ];

    expect(labels(sortRecentPlayoffFinishes(input))).toEqual([
      '#2 Summer 1 2025',
      '#2 Fall 2024',
      '#2 Spring 2024',
    ]);
  });

  it('keeps repeated placements and championships as separate rows', () => {
    const input = [
      finish(1, 'Spring 2025', '2025-03-11'),
      finish(1, 'Fall 2025', '2025-09-08'),
      finish(2, 'Fall 2024', '2024-09-03', 'Intermediate'),
      finish(2, 'Spring 2026', '2026-03-10', 'Intermediate'),
    ];

    expect(labels(sortRecentPlayoffFinishes(input))).toEqual([
      '#2 Spring 2026',
      '#1 Fall 2025',
      '#1 Spring 2025',
      '#2 Fall 2024',
    ]);
  });

  it('breaks a same-date tie by rank, then by season name', () => {
    const input = [
      finish(3, 'B Season', '2025-01-01'),
      finish(1, 'Z Season', '2025-01-01'),
      finish(3, 'A Season', '2025-01-01'),
    ];

    expect(labels(sortRecentPlayoffFinishes(input))).toEqual([
      '#1 Z Season',
      '#3 A Season',
      '#3 B Season',
    ]);
  });

  it('puts a finish with no start date last', () => {
    const input = [
      finish(1, 'Unknown Season', undefined),
      finish(2, 'Old', null),
      finish(4, 'Spring 2024', '2024-03-04'),
    ];

    expect(labels(sortRecentPlayoffFinishes(input))).toEqual([
      '#4 Spring 2024',
      '#1 Unknown Season',
      '#2 Old',
    ]);
  });

  it('does not change the input array (the Power Score reads its rank order)', () => {
    const input = [finish(1, 'Fall 2023', '2023-09-05'), finish(2, 'Spring 2026', '2026-03-10')];
    const before = [...input];

    sortRecentPlayoffFinishes(input);

    expect(input).toEqual(before);
  });
});

describe('selectRecentPlayoffFinishes', () => {
  it('shows only the 8 newest finishes, newest first', () => {
    const input = Array.from({ length: 11 }, (_, i) =>
      finish((i % 4) + 1, `Season ${2015 + i}`, `${2015 + i}-03-01`)
    );

    const result = selectRecentPlayoffFinishes(input);

    expect(RECENT_PLAYOFF_FINISHES_LIMIT).toBe(8);
    expect(result).toHaveLength(8);
    expect(result[0].season_name).toBe('Season 2025');
    expect(result[7].season_name).toBe('Season 2018');
  });
});
