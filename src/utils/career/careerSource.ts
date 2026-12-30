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

const seasonIdsOf = (rows: readonly ArchivedMatchData[]) =>
  new Set(rows.map((row) => row.season_id));

/**
 * The rows of a career read as the Record Book holds them, so that one check reads both
 * (checkCareers). The career reads do not ask for match ids, so each row gets its number:
 * every read gives a match once. Only while a season is moved to the archive can a match
 * be in both tables; then its results prove nothing here, and it counts as open.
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
  const inMatches = seasonIdsOf(currentMatches);
  const inArchive = seasonIdsOf(archivedMatches);
  const isOpen = (id: string) => id === currentSeasonId || (inMatches.has(id) && inArchive.has(id));

  const rows = seasonStats.flatMap((row) => (row.season_id ? [{ ...row, id: row.season_id }] : []));
  const seasons = new Map(
    rows.map(({ id, seasons: season }) => [
      id,
      {
        id,
        name: season?.name ?? '',
        startDate: season?.start_date ?? null,
        endDate: null,
        isActive: season?.is_active === true || isOpen(id),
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
      powerScore: row.power_score ?? null,
      matchWins: row.match_wins ?? 0,
      matchLosses: row.match_losses ?? 0,
      divisionName: row.division_name,
      gameWins: row.game_wins ?? 0,
      gameLosses: row.game_losses ?? 0,
    })),
    regularMatches: [...currentMatches, ...archivedMatches].map((row, index) => ({
      id: `match-${index}`,
      seasonId: row.season_id,
      date: null,
      team1Id: row.team1_id,
      team2Id: row.team2_id,
      winnerId: row.winner_id,
      isLevel: Boolean(row.team1_game_wins) && row.team1_game_wins === row.team2_game_wins,
      games: gamesOf(row.team1_game_wins, row.team2_game_wins),
    })),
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
