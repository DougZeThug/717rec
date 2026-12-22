import { beforeEach, describe, expect, it, vi } from 'vitest';

// Only the reads are faked. Grouping and assembly are the real functions.
const reads = vi.hoisted(() => ({
  pages: vi.fn(),
  divisionWeightsByName: vi.fn(),
  seasonStats: vi.fn(),
  playoffs: vi.fn(),
  activeSeason: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));

vi.mock('@/services/shared/pagination', () => ({
  fetchAllPages: (_buildPage: unknown, context: string) => reads.pages(context),
}));

vi.mock('@/services/divisionWeightsCache', () => ({
  fetchDivisionWeightsByName: () => reads.divisionWeightsByName(),
}));

vi.mock('@/services/career/CareerBulkFetchService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/career/CareerBulkFetchService')>()),
  primeBracketCache: () => Promise.resolve(),
  readSeasonStats: () => reads.seasonStats(),
  readPlayoffMatchesWithBrackets: () => reads.playoffs(),
  readActiveSeason: () => reads.activeSeason(),
}));

import { fetchCareerTableData } from '../CareerTableFetchService';

const TEAM_DIVISIONS = [
  { id: 'aces', divisions: { division_weight: 1 } },
  { id: 'bags', divisions: { division_weight: 0.35 } },
];

const MATCH = {
  winner_id: 'aces',
  loser_id: 'bags',
  team1_game_wins: 2,
  team2_game_wins: 1,
  team1_id: 'aces',
  team2_id: 'bags',
  season_id: 'fall-2026',
};

const SEASON_ROW = {
  team_id: 'aces',
  season_id: 'fall-2026',
  match_wins: 1,
  match_losses: 0,
  game_wins: 2,
  game_losses: 1,
  power_score: 0.8,
  career_power_score: 0.75,
  seasons: { name: 'Fall 2026', start_date: '2026-09-01' },
};

describe('fetchCareerTableData', () => {
  beforeEach(() => {
    reads.pages.mockImplementation((context: string) =>
      Promise.resolve(context === 'Failed to fetch bulk team divisions' ? TEAM_DIVISIONS : [MATCH])
    );
    reads.divisionWeightsByName.mockResolvedValue(new Map([['competitive', 1]]));
    reads.seasonStats.mockResolvedValue([SEASON_ROW]);
    reads.playoffs.mockResolvedValue({
      playoffMatches: [],
      bracketLookups: {
        bracketDivisionWeights: new Map(),
        bracketDivisionDisplayNames: new Map(),
        bracketSeasonMap: new Map(),
      },
    });
    reads.activeSeason.mockResolvedValue({ data: { id: 'fall-2026' }, error: null });
  });

  it('still builds the career table when the early division weights read fails', async () => {
    reads.divisionWeightsByName.mockRejectedValue(new Error('divisions are down'));

    const data = await fetchCareerTableData(Promise.resolve(['aces']));

    expect(reads.divisionWeightsByName).toHaveBeenCalledTimes(1);
    // Only the teams asked for, with the rows of other teams dropped.
    expect([...data.keys()]).toEqual(['aces']);
    const aces = data.get('aces');
    expect(aces?.teamDivisionWeight).toBe(1);
    expect(aces?.currentMatches).toEqual([MATCH]);
    expect(aces?.seasonStats).toHaveLength(1);
    expect(aces?.currentSeasonId).toBe('fall-2026');
    // The table path never reads archived matches or archived divisions.
    expect(aces?.archivedMatches).toBeNull();
    expect(aces?.teamDivisionMap.size).toBe(0);
  });

  it('answers an empty map when there are no teams', async () => {
    const data = await fetchCareerTableData(Promise.resolve([]));

    expect(data).toBeInstanceOf(Map);
    expect(data.size).toBe(0);
  });
});
