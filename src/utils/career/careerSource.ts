import type { MatchGames, RecordBookSource } from '@/utils/history/recordBook';

import type { ArchivedMatchData, PlayoffMatchData, SeasonStats } from './types';

interface CareerRows {
  seasonStats: readonly (SeasonStats & { team_id: string })[];
  currentMatches: readonly ArchivedMatchData[];
  archivedMatches: readonly ArchivedMatchData[];
  playoffMatches: readonly PlayoffMatchData[];
  bracketSeasonMap: Record<string, string>;
  bracketFormats: Record<string, string | null>;
  currentSeasonId: string | null;
}

const gamesOf = (one: number | null, two: number | null): MatchGames =>
  one === null || two === null ? null : [one, two];

/**
 * The current matches without the ones that are in the archive too: while a season is
 * archived, or when one stays behind, a match is in both tables and counts once. The
 * career reads do not ask for match ids, so what the rows hold tells a copy. A second
 * match with the same teams and score can pass for one: a result less proves nothing.
 */
const withoutCopies = ({
  currentMatches,
  archivedMatches,
}: Pick<CareerRows, 'currentMatches' | 'archivedMatches'>): ArchivedMatchData[] => {
  const contentOf = (row: ArchivedMatchData) =>
    [
      row.season_id,
      row.team1_id,
      row.team2_id,
      row.winner_id,
      row.team1_game_wins,
      row.team2_game_wins,
    ].join('|');
  const archived = new Map<string, number>();
  for (const row of archivedMatches) {
    archived.set(contentOf(row), (archived.get(contentOf(row)) ?? 0) + 1);
  }
  return currentMatches.filter((row) => {
    const copies = archived.get(contentOf(row)) ?? 0;
    archived.set(contentOf(row), copies - 1);
    return copies <= 0;
  });
};

/**
 * The rows of a career read as the Record Book holds them, so that one check reads both
 * (checkCareers). The career reads do not ask for match ids, so each row gets its number.
 */
export const careerSource = ({
  seasonStats,
  currentMatches,
  archivedMatches,
  playoffMatches,
  bracketSeasonMap,
  bracketFormats,
  currentSeasonId,
}: CareerRows): RecordBookSource => {
  const rows = seasonStats.flatMap((row) => (row.season_id ? [{ ...row, id: row.season_id }] : []));
  const seasons = new Map(
    rows.map(({ id, seasons: season }) => [
      id,
      {
        id,
        name: season?.name ?? '',
        startDate: season?.start_date ?? null,
        endDate: null,
        isActive: season?.is_active === true || id === currentSeasonId,
        playoffsActive: season?.playoffs_active === true,
      },
    ])
  );

  return {
    seasons: [...seasons.values()],
    teams: [],
    seasonStats: rows.map((row) => ({
      teamId: row.team_id,
      seasonId: row.id,
      champion: row.champion === true,
      runnerUp: row.runner_up === true,
      playoffRank: row.playoff_rank,
      powerScore: row.power_score ?? null,
      matchWins: row.match_wins ?? 0,
      matchLosses: row.match_losses ?? 0,
      divisionName: row.division_name,
      gameWins: row.game_wins ?? 0,
      gameLosses: row.game_losses ?? 0,
    })),
    regularMatches: [...withoutCopies({ currentMatches, archivedMatches }), ...archivedMatches].map(
      (row, index) => ({
        id: `match-${index}`,
        seasonId: row.season_id,
        date: null,
        team1Id: row.team1_id,
        team2Id: row.team2_id,
        winnerId: row.winner_id,
        isLevel: Boolean(row.team1_game_wins) && row.team1_game_wins === row.team2_game_wins,
        games: gamesOf(row.team1_game_wins, row.team2_game_wins),
      })
    ),
    playoffMatches: playoffMatches.map((row, index) => ({
      id: `playoff-${index}`,
      bracketId: row.bracket_id,
      round: row.round ?? null,
      position: row.position ?? null,
      matchType: row.match_type ?? null,
      team1Id: row.team1_id,
      team2Id: row.team2_id,
      winnerId: row.winner_id,
      games: gamesOf(row.team1_score, row.team2_score),
    })),
    brackets: Object.entries(bracketSeasonMap).map(([id, seasonId]) => ({
      id,
      seasonId,
      format: bracketFormats[id] ?? null,
    })),
  };
};
