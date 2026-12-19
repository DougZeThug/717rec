import { render, renderHook, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';

/**
 * Home's Top Teams and the official Standings read the same teams but rank them
 * on purpose by different rules (docs/agents/LEAGUE_CONTEXT.md):
 *
 * - Top Teams (IndexSections TopTeamsSection): the raw Power Score, highest
 *   first.
 * - Standings (useTeamRankings): the Power Score as shown, to one decimal; on a
 *   tie, the higher division, then win %, then name.
 *
 * This fixture makes them disagree: Pin Pals (Recreational, 71.04) and Rail
 * Riders (Competitive, 70.96) both show 71.0. The raw score puts Pin Pals
 * first; Standings puts Rail Riders first because Competitive is the higher
 * division. Both orders are correct, and both are pinned here.
 */
const team = (
  id: string,
  name: string,
  divisionName: string,
  powerScore: number | null,
  wins: number,
  losses: number
): Team =>
  ({
    id,
    name,
    divisionName,
    power_score: powerScore,
    wins,
    losses,
    game_wins: wins * 2,
    game_losses: losses * 2,
    win_percentage: wins + losses > 0 ? wins / (wins + losses) : 0,
    game_win_percentage: wins + losses > 0 ? wins / (wins + losses) : 0,
    sos: 0.5,
    close_match_losses: 0,
    imageUrl: null,
    logoUrl: null,
  }) as unknown as Team;

const FIXTURE: Team[] = [
  team('t-rail', 'Rail Riders', 'Competitive', 70.96, 5, 5),
  team('t-late', 'Late Joiners', 'Intermediate', null, 0, 0),
  team('t-pins', 'Pin Pals', 'Recreational', 71.04, 8, 2),
  team('t-dogs', 'Off Dogs', 'Intermediate', 80.2, 7, 3),
];

vi.mock('@/hooks/useTeams', () => ({
  useTeams: () => ({ teams: FIXTURE, isLoading: false, error: null, fetchTeams: vi.fn() }),
}));
// Standings' other sources: no previous week and no matches (no streaks).
vi.mock('@/hooks/rankings/usePreviousRankings', () => ({
  usePreviousRankings: () => ({ previousRankings: {}, lastUpdated: null }),
}));
vi.mock('@/hooks/rankings/useRankingsData', () => ({
  useRankingsData: () => ({ latestMatches: [], matchesLoading: false, matchesError: null }),
}));
// The Top Teams card is covered by TopTeams.test.tsx; the stub lists its teams in order.
vi.mock('@/components/home/TopTeams', () => ({
  default: ({ teams }: { teams: Team[] }) => (
    <ol data-testid="top-teams">
      {teams.map((t) => (
        <li key={t.id}>{t.name}</li>
      ))}
    </ol>
  ),
}));

import { useTeamRankings } from '@/hooks/useTeamRankings';

import { TopTeamsSection } from '../IndexSections';

describe('Top Teams and Standings on the same teams', () => {
  it('Top Teams orders by the raw Power Score', async () => {
    render(<TopTeamsSection />);

    const rows = (await screen.findByTestId('top-teams')).querySelectorAll('li');
    expect(Array.from(rows, (li) => li.textContent)).toEqual([
      'Off Dogs',
      'Pin Pals',
      'Rail Riders',
      'Late Joiners',
    ]);
  });

  it('Standings orders by the shown score, then the higher division', () => {
    const { result } = renderHook(() => useTeamRankings());

    expect(result.current.rankings.map((r) => r.teamName)).toEqual([
      'Off Dogs',
      'Rail Riders',
      'Pin Pals',
      'Late Joiners',
    ]);
    // The tie is real on screen: both show 71.0.
    const shown = result.current.rankings
      .filter((r) => r.teamName === 'Rail Riders' || r.teamName === 'Pin Pals')
      .map((r) => r.powerScore?.toFixed(1));
    expect(shown).toEqual(['71.0', '71.0']);
  });
});
