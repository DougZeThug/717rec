/**
 * One finished season's stored rows, checked against the league's results, for
 * the History page. A result that was corrected after the season closed leaves
 * the old figures in the row. The stored row itself is never changed: the
 * History editor saves that one back.
 */
import type { RecordBookSource, RecordSeasonStat } from './recordBook';
import { verifiedStats } from './verifiedTitles';
import { checkTotals, GAMES_TO_WIN, scoreRange } from './verifiedTotals';

/** On a row whose stored figures are older than its results. */
export interface OldFigures {
  /** The wins and losses in the row were counted again from the results. */
  isCounted: boolean;
  /** So were the games. */
  areGamesCounted: boolean;
  /** The most that each figure can be now. */
  mostWins: number;
  mostGameWins: number;
  highestScore: number;
}

interface StoredRow {
  team_id: string;
  season_id: string;
  match_wins: number;
  match_losses: number;
  game_wins: number;
  game_losses: number;
  power_score: number | null;
  champion: boolean;
  denied_place_record?: unknown;
}

type Checked<T> = T & { old_figures?: OldFigures };

const isSameRow = (row: StoredRow, stat: RecordSeasonStat): boolean =>
  row.match_wins === stat.matchWins &&
  row.match_losses === stat.matchLosses &&
  row.game_wins === stat.gameWins &&
  row.game_losses === stat.gameLosses &&
  row.power_score === stat.powerScore;

/**
 * The rows with the wins and losses that the results hold. The two come from
 * separate reads: when `source` does not hold these same rows, it is of another
 * moment and denies nothing.
 */
export const checkSeasonRows = <T extends StoredRow>(
  rows: readonly T[],
  source: RecordBookSource
): Checked<T>[] => {
  const seasonId = rows[0]?.season_id;
  const stats = new Map(
    source.seasonStats
      .filter((stat) => stat.seasonId === seasonId)
      .map((stat) => [stat.teamId, stat])
  );
  const isSameMoment = rows.every((row) => {
    const stat = stats.get(row.team_id);
    return stat !== undefined && isSameRow(row, stat);
  });
  if (!isSameMoment) return [...rows];

  const season: RecordBookSource = {
    ...source,
    seasonStats: [...stats.values()],
    brackets: source.brackets.filter((bracket) => bracket.seasonId === seasonId),
    regularMatches: source.regularMatches.filter((match) => match.seasonId === seasonId),
  };
  // A title that the season's own, newer read denies, and these results do not yet.
  // Not a second place: that team won the corrected final, and no win of it is lost.
  const known = new Set(verifiedStats(season).doubted.map((stat) => stat.teamId));
  const doubted = rows
    .filter((row) => row.champion && row.denied_place_record && !known.has(row.team_id))
    .map((row) => ({ teamId: row.team_id, seasonId: row.season_id }));
  const totalsOf = checkTotals(season, doubted);

  return rows.map((row) => {
    const stat = stats.get(row.team_id);
    const totals = stat && totalsOf(stat);
    if (!stat || !totals?.isStale) return row;
    const { record, games, mostWins, offsets } = totals;
    const gained = Math.max(0, mostWins - row.match_wins) + offsets;
    return {
      ...row,
      match_wins: record?.wins ?? row.match_wins,
      match_losses: record?.losses ?? row.match_losses,
      game_wins: games?.wins ?? row.game_wins,
      game_losses: games?.losses ?? row.game_losses,
      old_figures: {
        isCounted: record !== null,
        areGamesCounted: games !== null,
        mostWins,
        mostGameWins: games?.wins ?? row.game_wins + gained * GAMES_TO_WIN,
        highestScore: scoreRange(stat, totals).high,
      },
    };
  });
};

/** The team at the top of each figure. Null: a row with old figures could hold it. */
export interface SeasonLeaders<T> {
  mostWins: T | null;
  highestScore: T | null;
  mostGameWins: T | null;
  /** The one team ahead of all others in all three. */
  leader: T | null;
}

/**
 * Who leads a season in match wins, Power Score and game wins. The first row
 * wins a tie. Nobody moves up in the place of a team under review.
 */
export const pickSeasonLeaders = <T extends StoredRow>(
  rows: readonly Checked<T>[]
): SeasonLeaders<Checked<T>> => {
  const lead = (
    isOld: (row: Checked<T>) => boolean,
    valueOf: (row: Checked<T>) => number,
    mostOf: (old: OldFigures) => number
  ) => {
    const sure = rows.filter((row) => !isOld(row));
    const best = Math.max(...sure.map(valueOf));
    const isInReview = rows.some(
      (row) => isOld(row) && row.old_figures && mostOf(row.old_figures) >= best
    );
    const holders = isInReview ? [] : sure.filter((row) => valueOf(row) === best);
    return {
      first: holders[0] ?? null,
      only: holders.length === 1 && best > 0 ? holders[0] : null,
    };
  };
  const wins = lead(
    (row) => row.old_figures?.isCounted === false,
    (row) => row.match_wins,
    (old) => old.mostWins
  );
  const score = lead(
    (row) => row.old_figures !== undefined,
    (row) => row.power_score ?? 0,
    (old) => old.highestScore
  );
  const games = lead(
    (row) => row.old_figures?.areGamesCounted === false,
    (row) => row.game_wins,
    (old) => old.mostGameWins
  );
  const isOneTeam = wins.only === score.only && wins.only === games.only;
  return {
    mostWins: wins.first,
    highestScore: score.first,
    mostGameWins: games.first,
    leader: isOneTeam ? wins.only : null,
  };
};
