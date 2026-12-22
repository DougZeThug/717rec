import { render, renderHook, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match, Ranking, Team } from '@/types';
import { type RankingSortField, sortRankings } from '@/utils/rankingUtils';

/**
 * Standings rows draw before the matches read arrives. The claim: in season,
 * every row field but the streak, and the order under every sort but streak,
 * come from the teams read alone. So a row drawn with no matches must be the
 * row drawn with them, Streak cell aside.
 *
 * The oracle: the real useTeamRankings and the real table (desktop, both
 * views, and the phone cards), once with no matches and once with them, for
 * every sort but streak in both directions. The league has a shown-score tie
 * at a .x5 edge, all-null scores, a Hidden opponent, a tie match and live
 * playoff matches (no date, ordered by orderKey).
 */

const mocks = vi.hoisted(() => ({ isMobile: false }));

vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mocks.isMobile }));
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));
// Badges come from their own read, not the matches: the same in both draws.
vi.mock('@/hooks/useTeamBadges', () => ({
  useAllTeamBadges: () => ({ data: [], isLoading: false }),
  useTeamBadges: () => ({ data: [], isLoading: false }),
}));
// Last week's ranks, so the trend arrows are drawn (and compared) too.
vi.mock('@/hooks/rankings/usePreviousRankings', () => ({
  usePreviousRankings: () => ({
    previousRankings: { c1: 2, c2: 1, c3: 3, i1: 5, r2: 4, r3: 9 },
    lastUpdated: '2026-12-14T12:00:00Z',
  }),
}));
// The page hands the teams and matches in; the hook's own reads stay empty.
vi.mock('@/hooks/rankings/useRankingsData', () => ({
  useRankingsData: () => ({
    latestMatches: undefined,
    matchesLoading: true,
    matchesError: null,
    refetchMatches: vi.fn(),
  }),
}));
vi.mock('@/hooks/useTeams', () => ({
  useTeams: () => ({ teams: [], isLoading: false, error: null, fetchTeams: vi.fn() }),
}));

import RankingsTable from '@/components/stats/RankingsTable';
import { StreakPendingContext } from '@/components/stats/streakPending';
import { useTeamRankings } from '@/hooks/useTeamRankings';

// ─── The league (as the teams read gives it: Hidden teams already left out) ──

const team = (
  id: string,
  name: string,
  divisionName: string,
  powerScore: number | null,
  wins: number,
  losses: number,
  extra: Partial<Team> = {}
): Team =>
  ({
    id,
    name,
    divisionName,
    logoUrl: `${id}.png`,
    imageUrl: null,
    wins,
    losses,
    game_wins: wins * 2,
    game_losses: losses * 2 + 1,
    win_percentage: wins + losses > 0 ? wins / (wins + losses) : 0,
    game_win_percentage: wins + losses > 0 ? (wins * 2) / (wins * 2 + losses * 2 + 1) : 0,
    sos: 0.61,
    power_score: powerScore,
    close_match_losses: losses > 1 ? 1 : 0,
    ...extra,
  }) as unknown as Team;

const TEAMS: Team[] = [
  // 64.25 and 64.34 both show 64.3 (64.25 rounds up at the .x5 edge), and so
  // does Irons' 64.3: a three-way shown tie, broken by division, then win %.
  team('c1', 'Aces', 'Competitive', 64.25, 5, 1),
  team('c2', 'Bulls', 'Competitive', 64.34, 4, 2),
  team('c3', 'Cobras', 'Competitive', 71.05, 3, 3),
  team('c4', 'Drakes', 'Competitive', 71.0, 6, 0),
  team('i1', 'Irons', 'Intermediate', 64.3, 6, 0),
  // Not played: null scores, ordered by division, win %, then name.
  team('i2', 'Jets', 'Intermediate', null, 0, 0),
  team('i3', 'Kites', 'Intermediate', null, 0, 0),
  team('r1', 'Rams', 'Recreational', null, 0, 0),
  team('r2', 'Owls', 'Recreational', 40.0, 1, 3),
  team('r3', 'Pikes', 'Recreational', 40.04, 2, 2),
];

let seq = 0;
const played = (
  t1: string,
  t2: string,
  winner: string | undefined,
  date: string | undefined,
  orderKey?: number
): Match => ({
  id: `m${++seq}`,
  team1Id: t1,
  team2Id: t2,
  winnerId: winner,
  loserId: winner === undefined ? undefined : [t1, t2].find((t) => t !== winner),
  date,
  orderKey,
  iscompleted: true,
});

const MATCHES: Match[] = [
  played('c1', 'c2', 'c1', '2026-10-01T19:00:00Z'),
  played('c3', 'c4', 'c4', '2026-10-01T19:30:00Z'),
  // H is Hidden now (dropped out): its games still count for its opponents.
  played('c2', 'h1', 'c2', '2026-10-08T19:00:00Z'),
  played('h1', 'r2', 'h1', '2026-10-08T19:30:00Z'),
  // A tie: completed, no winner. It breaks no streak and makes none.
  played('i1', 'r3', undefined, '2026-10-15T19:00:00Z'),
  played('r3', 'r2', 'r3', '2026-10-15T19:30:00Z'),
  played('c1', 'c3', 'c3', '2026-10-22T19:00:00Z'),
  played('c3', 'c2', 'c3', '2026-10-29T19:00:00Z'),
  played('i1', 'c4', 'i1', '2026-10-29T19:30:00Z'),
  // Not finished: left out of every streak.
  { ...played('c4', 'r3', 'c4', '2026-11-05T19:00:00Z'), iscompleted: false },
  // Playoffs live: no date, ordered after the season by orderKey.
  played('c3', 'r3', 'c3', undefined, Date.parse('2026-11-20T00:00:00Z')),
  played('c3', 'c1', 'c3', undefined, Date.parse('2026-11-20T00:00:01Z')),
  played('r2', 'c2', 'r2', undefined, Date.parse('2026-11-20T00:00:02Z')),
];

const NON_STREAK_SORTS: RankingSortField[] = [
  'powerScore',
  'winPercentage',
  'sos',
  'wins',
  'gamesWon',
  'gameWinPercentage',
  'teamName',
];

const rankingsWith = (matches: Match[]): Ranking[] =>
  renderHook(() => useTeamRankings(TEAMS, matches)).result.current.rankings;

const withoutStreak = (rows: Ranking[]) => rows.map(({ streak: _streak, ...rest }) => rest);

/** The text of every body row, cell by cell, with the Streak column taken out. */
const tableRows = (container: HTMLElement): string[][] => {
  const tables = within(container).queryAllByRole('table');
  return tables.flatMap((table) => {
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((cell) => cell.textContent ?? '');
    const streakAt = headers.findIndex((text) => text.includes('Streak'));
    return within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) =>
        within(row)
          .queryAllByRole('cell')
          .map((cell) => cell.textContent ?? '')
          .filter((_, index) => index !== streakAt)
      );
  });
};

const streakCells = (container: HTMLElement): string[] =>
  within(container)
    .queryAllByRole('table')
    .flatMap((table) => {
      const headers = within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent ?? '');
      const streakAt = headers.findIndex((text) => text.includes('Streak'));
      return within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).queryAllByRole('cell')[streakAt]?.textContent ?? '');
    });

const drawTable = (
  rankings: Ranking[],
  { pending, search, unified }: { pending: boolean; search: string; unified: boolean }
) =>
  render(
    <MemoryRouter initialEntries={[`/stats${search}`]}>
      <StreakPendingContext.Provider value={pending ? 'loading' : false}>
        <RankingsTable
          rankings={rankings}
          showUnified={unified}
          view={unified ? 'all' : 'division'}
        />
      </StreakPendingContext.Provider>
    </MemoryRouter>
  );

const searchFor = (field: RankingSortField, direction: 'asc' | 'desc') => {
  if (field === 'powerScore' && direction === 'desc') return '';
  return `?sort=${direction === 'asc' ? `${field}-asc` : field}`;
};

beforeEach(() => {
  mocks.isMobile = false;
});

describe('Standings rows with and without the matches read', () => {
  it('gives the same rows, in the same order, but for the streak', () => {
    const pending = rankingsWith([]);
    const loaded = rankingsWith(MATCHES);

    expect(withoutStreak(pending)).toEqual(withoutStreak(loaded));
    // The fixture really has streaks to wait for.
    expect(loaded.filter((row) => row.streak).length).toBeGreaterThan(4);
    expect(pending.every((row) => row.streak === undefined)).toBe(true);
    // The cases the fixture is built for, in the official order.
    // 71.05 shows 71.0 (it is stored just under .05), the same as Drakes' 71.0:
    // the better win % goes first.
    expect(loaded.map((row) => row.teamId)).toEqual([
      'c4',
      'c3',
      'c1',
      'c2',
      'i1',
      'r3',
      'r2',
      'i2',
      'i3',
      'r1',
    ]);
  });

  it.each(NON_STREAK_SORTS.flatMap((field) => [[field, 'desc'] as const, [field, 'asc'] as const]))(
    'sorts the same by %s (%s)',
    (field, direction) => {
      const pending = sortRankings(rankingsWith([]), field, direction);
      const loaded = sortRankings(rankingsWith(MATCHES), field, direction);

      expect(withoutStreak(pending)).toEqual(withoutStreak(loaded));
    }
  );

  // Why the page still waits when sorted by streak: there the order IS the matches.
  it('orders differently by streak, so a streak sort must wait for the matches', () => {
    const pending = sortRankings(rankingsWith([]), 'streak', 'desc');
    const loaded = sortRankings(rankingsWith(MATCHES), 'streak', 'desc');

    expect(pending.map((row) => row.teamId)).not.toEqual(loaded.map((row) => row.teamId));
  });

  describe.each([
    { label: 'division tables', unified: false },
    { label: 'whole-league table', unified: true },
  ])('the desktop $label', ({ unified }) => {
    it.each(
      NON_STREAK_SORTS.flatMap((field) => [[field, 'desc'] as const, [field, 'asc'] as const])
    )('draws the same cells under sort %s (%s), Streak aside', (field, direction) => {
      const search = searchFor(field, direction);
      const before = drawTable(rankingsWith([]), { pending: true, search, unified });
      const rowsBefore = tableRows(before.container);
      const streaksBefore = streakCells(before.container);
      before.unmount();

      const after = drawTable(rankingsWith(MATCHES), { pending: false, search, unified });
      const rowsAfter = tableRows(after.container);
      const streaksAfter = streakCells(after.container);

      expect(rowsBefore.length).toBe(TEAMS.length);
      expect(rowsBefore).toEqual(rowsAfter);
      // Before: a placeholder, never "N/A" (which reads as "no completed match").
      expect(streaksBefore.every((text) => text === 'Streak not loaded')).toBe(true);
      expect(streaksAfter).toContain('W4');
      expect(streaksAfter).toContain('N/A');
    });
  });

  it.each(NON_STREAK_SORTS)('draws the same phone cards under sort %s', (field) => {
    mocks.isMobile = true;
    const search = searchFor(field, 'desc');
    const before = drawTable(rankingsWith([]), { pending: true, search, unified: false });
    const textBefore = before.container.textContent;
    before.unmount();

    const after = drawTable(rankingsWith(MATCHES), { pending: false, search, unified: false });

    expect(textBefore).toBe(after.container.textContent);
  });
});
