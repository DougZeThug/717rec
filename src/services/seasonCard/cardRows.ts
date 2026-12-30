/**
 * The reads and the row shapes that one team's season card and the champions of
 * a season share, so both tell a result the same way.
 */
import { BRACKET_FORMATS } from '@/constants/brackets';
import { supabase } from '@/integrations/supabase/client';
import type { CardBracket, CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { handleDatabaseError } from '@/utils/errorHandler';
import { readSeeds } from '@/utils/seasonCard/readSeeds';
import { newestSeasonFirst } from '@/utils/teamDetailsUtils/lastSeason';

export const STAT_COLUMNS =
  'team_id, season_id, match_wins, match_losses, game_wins, game_losses, champion, runner_up, playoff_rank, division_name, seasons!inner(name, start_date, is_active, playoffs_active)';
export const MATCH_COLUMNS =
  'id, season_id, date, team1_id, team2_id, winner_id, team1_game_wins, team2_game_wins';
/** Two foreign keys join playoff_matches to brackets, so the embed names one. */
export const PLAYOFF_COLUMNS =
  'id, bracket_id, round, position, match_type, team1_id, team2_id, winner_id, team1_score, team2_score, brackets!playoff_matches_bracket_id_fkey(season_id, format, uses_brackets_manager)';

export interface StatRow {
  season_id: string;
  match_wins: number;
  match_losses: number;
  game_wins: number;
  game_losses: number;
  champion: boolean | null;
  runner_up: boolean | null;
  playoff_rank: number | null;
  division_name: string | null;
  seasons: {
    name: string;
    start_date: string | null;
    is_active: boolean | null;
    playoffs_active: boolean | null;
  };
}

interface Sides {
  id: string;
  team1_id: string | null;
  team2_id: string | null;
  winner_id: string | null;
}

export interface RegularRow extends Sides {
  season_id: string | null;
  date: string | null;
  team1_game_wins: number | null;
  team2_game_wins: number | null;
}

export interface PlayoffRow extends Sides {
  bracket_id: string | null;
  round: number | null;
  position: number;
  match_type: string;
  team1_score: number | null;
  team2_score: number | null;
  brackets: {
    season_id: string | null;
    format: string | null;
    uses_brackets_manager: boolean | null;
  } | null;
}

/** The seasons of one team, newest first. */
export const toCardSeasons = (rows: readonly StatRow[]): CardSeason[] =>
  rows
    .map((row) => ({
      ...row,
      seasonId: row.season_id,
      seasonStartDate: row.seasons.start_date,
    }))
    .sort(newestSeasonFirst)
    .map((row) => ({
      id: row.season_id,
      name: row.seasons.name,
      startDate: row.seasons.start_date,
      isOver: row.seasons.is_active !== true && row.seasons.playoffs_active !== true,
      divisionName: isHiddenDivisionName(row.division_name) ? null : row.division_name,
      matchWins: row.match_wins,
      matchLosses: row.match_losses,
      gameWins: row.game_wins,
      gameLosses: row.game_losses,
      playoffRank: row.playoff_rank,
      isChampion: row.champion === true,
      isRunnerUp: row.runner_up === true,
    }));

/**
 * The games, or null when they are not stored or do not agree with the result:
 * a corrected winner can stand beside the old count ("won 1–2"). The same rule
 * as src/utils/matchResult.ts.
 */
const readGames = (
  result: CardMatch['result'],
  [us, them]: [number | null, number | null]
): CardMatch['games'] => {
  if (us === null || them === null || us + them === 0) return null;
  const agrees = { W: us > them, L: us < them, T: us === them }[result];
  return agrees ? [us, them] : null;
};

/** A result from the team's side. */
const toCardMatch = (
  teamId: string,
  row: Sides,
  games: [number | null, number | null],
  rest: Pick<CardMatch, 'seasonId' | 'date' | 'playoff'>
): CardMatch => {
  const isTeam1 = row.team1_id === teamId;
  const lost = row.winner_id === null ? 'T' : 'L';
  const result = row.winner_id === teamId ? 'W' : lost;
  const [us, them] = isTeam1 ? games : [games[1], games[0]];
  const told = readGames(result, [us, them]);
  return {
    id: row.id,
    opponentId: isTeam1 ? row.team2_id : row.team1_id,
    result,
    games: told,
    ...(!told && us !== null && them !== null && { deniedGames: [us, them] }),
    ...rest,
  };
};

/**
 * One team's matches, from its own side. Two regular rows with one id are one
 * match, and the later row counts. A bye has no opponent and is no match, and a
 * playoff match without a winner was not played.
 */
export const toCardMatches = (
  teamId: string,
  { regular, playoffs }: { regular: readonly RegularRow[]; playoffs: readonly PlayoffRow[] }
): CardMatch[] => {
  const byId = new Map(
    regular.map((row) => [
      row.id,
      toCardMatch(teamId, row, [row.team1_game_wins, row.team2_game_wins], {
        seasonId: row.season_id,
        date: row.date,
        playoff: null,
      }),
    ])
  );
  const inPlayoffs = playoffs
    .filter((row) => row.winner_id !== null)
    .map((row) =>
      toCardMatch(teamId, row, [row.team1_score, row.team2_score], {
        seasonId: row.brackets?.season_id ?? null,
        date: null,
        playoff: {
          group: row.match_type,
          round: row.round,
          position: row.position,
          // In single elimination that half of the bracket is the third-place match.
          isFinal: row.match_type === 'finals' && row.brackets?.format === BRACKET_FORMATS.DOUBLE,
          bracketId: row.bracket_id,
        },
      })
    )
    .filter((match) => match.opponentId !== null);
  return [...byId.values(), ...inPlayoffs];
};

/**
 * The teams that lost the last final of a bracket of the season. Double
 * elimination only: in single elimination that half is the third-place match.
 * Two old brackets hold both finals in one round, so the position counts too.
 */
const fetchBeatenFinalists = async (seasonId: string): Promise<Set<string | null>> => {
  const { data, error } = await supabase
    .from('playoff_matches')
    .select(
      'bracket_id, team1_id, team2_id, winner_id, brackets!playoff_matches_bracket_id_fkey!inner(season_id, format)'
    )
    .eq('match_type', 'finals')
    .eq('brackets.season_id', seasonId)
    .eq('brackets.format', BRACKET_FORMATS.DOUBLE)
    .not('winner_id', 'is', null)
    .order('round')
    .order('position');
  if (error) handleDatabaseError(error, 'Failed to fetch the finals of the season');
  const lastFinals = new Map((data ?? []).map((row) => [row.bracket_id, row]));
  return new Set(
    [...lastFinals.values()].map((row) =>
      row.winner_id === row.team1_id ? row.team2_id : row.team1_id
    )
  );
};

/**
 * The champions of a season, and the teams that dropped out of it. A final that
 * was corrected after the season closed leaves the old champion's flag, so a
 * team that lost the last final is no champion on any card.
 */
export const fetchField = async (
  seasonId: string
): Promise<Pick<SeasonCardSource, 'champions' | 'droppedOut'>> => {
  const [{ data, error }, beaten] = await Promise.all([
    supabase
      .from('team_season_stats')
      .select('team_id, champion, playoff_rank, division_name')
      .eq('season_id', seasonId),
    fetchBeatenFinalists(seasonId),
  ]);
  if (error) handleDatabaseError(error, 'Failed to fetch the champions of the season');
  const teams = data ?? [];
  return {
    champions: Object.fromEntries(
      teams
        // A flag beside another stored place is not a confirmed title.
        .filter((row) => row.champion === true && (row.playoff_rank ?? 1) === 1)
        .filter((row) => !beaten.has(row.team_id))
        .map((row) => [row.team_id, row.division_name])
    ),
    droppedOut: teams
      .filter((row) => isHiddenDivisionName(row.division_name))
      .map((row) => row.team_id),
  };
};

/**
 * Every round and every seed of the brackets these matches are in, so a card
 * can name a round as the bracket page does, and say where a team started. The
 * team's own matches do not say how many rounds came after them.
 */
export const fetchBrackets = async (
  playoffs: readonly PlayoffRow[]
): Promise<Record<string, CardBracket>> => {
  const brackets = new Map(
    playoffs.flatMap((row) => (row.bracket_id ? [[row.bracket_id, row.brackets] as const] : []))
  );
  if (brackets.size === 0) return {};
  const ids = [...brackets.keys()];
  const [{ data, error }, { data: entries, error: seedError }] = await Promise.all([
    supabase.from('playoff_matches').select('bracket_id, match_type, round').in('bracket_id', ids),
    // The list the bracket was made from: `position` is the seed.
    supabase
      .from('participant')
      .select('tournament_id, team_id, position')
      .in('tournament_id', ids),
  ]);
  if (error) handleDatabaseError(error, 'Failed to fetch the rounds of the bracket');
  if (seedError) handleDatabaseError(seedError, 'Failed to fetch the seeds of the bracket');

  const found: Record<string, CardBracket> = {};
  for (const [id, bracket] of brackets) {
    const rounds: Record<string, number[]> = {};
    for (const row of data ?? []) {
      if (bracket?.format !== BRACKET_FORMATS.DOUBLE) break;
      if (row.bracket_id !== id || row.round === null) continue;
      rounds[row.match_type] = [...new Set([...(rounds[row.match_type] ?? []), row.round])].sort(
        (a, b) => a - b
      );
    }
    const seeds = readSeeds(
      (entries ?? [])
        .filter((entry) => entry.tournament_id === id)
        .map((entry) => ({ teamId: entry.team_id, position: entry.position }))
    );
    found[id] = { drawable: bracket?.uses_brackets_manager !== false, rounds, seeds };
  }
  return found;
};
