/**
 * What the league's own results say about a team's career figures. They add up the
 * stored season records, so a result corrected after its season closed leaves the old
 * wins, games, titles and Power Score in every one of them.
 *
 * The one rule for Compare, the team page, the badges, the career table, the report
 * card and the Record Book. It decides nothing new: each season is checked as History
 * and the season card do it (checkTotals, bracketDenies), and the answers are added up.
 *  - The results give the right figure: it takes the place of the stored one.
 *  - They only prove the stored one wrong: it is under review, with what it can be.
 *  - A Power Score is never worked out again here: old results, so under review.
 *  - Fewer results than the record counts prove nothing: the stored figure stays.
 */
import type { CareerRanking, CareerReview, FigureRange } from '@/types/career';
import type { RecordBookSource, RecordSeasonStat } from '@/utils/history/recordBook';
import { findDeniedPlace } from '@/utils/history/verifiedTitles';
import {
  type CheckedTotals,
  checkTotals,
  GAMES_TO_WIN,
  scoreRange,
} from '@/utils/history/verifiedTotals';

/** What a title and a second place add to a career Power Score, in a division of weight 1. */
const TITLE_POINTS = 7;
const RUNNER_UP_POINTS = 4;

/** What the stored sums of one team are off by. `low` and `high` are the same when it is known. */
export interface CareerCheck {
  wins: FigureRange;
  losses: FigureRange;
  gameWins: FigureRange;
  gameLosses: FigureRange;
  titles: FigureRange;
  runnerUps: FigureRange;
  /** Each season's Power Score times its matches, and the points for titles. */
  seasonScores: FigureRange;
  bonus: FigureRange;
  isRecordKnown: boolean;
  areGamesKnown: boolean;
  isScoreKnown: boolean;
  /** Matches that are on one side only: in the record, or in the results. */
  doubtfulMatches: number;
  /** The seasons whose stored title or second place the results deny. */
  deniedSeasons: Set<string>;
}

/** The figures of a career that its season records add up to. */
type CareerFigures = Pick<
  CareerRanking,
  | 'careerMatchWins'
  | 'careerMatchLosses'
  | 'careerGameWins'
  | 'careerGameLosses'
  | 'careerSweepRate'
  | 'careerSos'
  | 'careerPowerScore'
  | 'championships'
  | 'runnerUps'
>;

const none = (): FigureRange => ({ low: 0, high: 0 });
const newCheck = (): CareerCheck => ({
  wins: none(),
  losses: none(),
  gameWins: none(),
  gameLosses: none(),
  titles: none(),
  runnerUps: none(),
  seasonScores: none(),
  bonus: none(),
  isRecordKnown: true,
  areGamesKnown: true,
  isScoreKnown: true,
  doubtfulMatches: 0,
  deniedSeasons: new Set(),
});

const rowKey = ({ teamId, seasonId }: Pick<RecordSeasonStat, 'teamId' | 'seasonId'>): string =>
  `${teamId}|${seasonId}`;

const widen = (range: FigureRange, low: number, high = low): void => {
  range.low += low;
  range.high += high;
};

/** One season whose results changed after its record was made. */
const addOldSeason = (check: CareerCheck, row: RecordSeasonStat, totals: CheckedTotals): void => {
  const { matchWins, matchLosses, gameWins, gameLosses } = row;
  widen(check.wins, totals.fewestWins - matchWins, totals.mostWins - matchWins);
  widen(check.losses, totals.fewestLosses - matchLosses, totals.mostLosses - matchLosses);
  if (!totals.record) {
    check.isRecordKnown = false;
    check.doubtfulMatches +=
      totals.mostWins - totals.fewestWins + totals.mostLosses - totals.fewestLosses;
  }
  if (totals.games) {
    widen(check.gameWins, totals.games.wins - gameWins);
    widen(check.gameLosses, totals.games.losses - gameLosses);
  } else {
    check.areGamesKnown = false;
    const moved =
      Math.max(matchWins - totals.fewestWins, totals.mostWins - matchWins) +
      Math.max(matchLosses - totals.fewestLosses, totals.mostLosses - matchLosses) +
      totals.offsets;
    widen(check.gameWins, -Math.min(gameWins, moved * GAMES_TO_WIN), moved * GAMES_TO_WIN);
    widen(check.gameLosses, -Math.min(gameLosses, moved * GAMES_TO_WIN), moved * GAMES_TO_WIN);
  }
  if (row.powerScore === null) return;
  check.isScoreKnown = false;
  const score = scoreRange(row, totals);
  const share = 100 * (matchWins + matchLosses);
  widen(
    check.seasonScores,
    (score.low - row.powerScore) * share,
    (score.high - row.powerScore) * share
  );
};

/** The season records that a result can deny: a season that still runs is counted live. */
const closedRows = (source: RecordBookSource): RecordSeasonStat[] => {
  const closed = new Set(
    source.seasons
      .filter((season) => !season.isActive && !season.playoffsActive)
      .map(({ id }) => id)
  );
  return source.seasonStats.filter((row) => closed.has(row.seasonId));
};

/**
 * Checks every career against the results of the closed seasons. Only a team with a
 * figure that they deny is in the answer.
 */
export const checkCareers = (source: RecordBookSource): ReadonlyMap<string, CareerCheck> => {
  const rows = closedRows(source);
  const totalsOf = checkTotals(source);
  const checks = new Map<string, CareerCheck>();
  const checkOf = (teamId: string): CareerCheck => {
    const check = checks.get(teamId) ?? newCheck();
    checks.set(teamId, check);
    return check;
  };

  // The winner of a last final that the stored records give to another team can have a
  // title more. Its own results say so, and so do those of the champion that lost it.
  const champions = new Set(rows.filter((row) => row.champion).map(rowKey));
  const possible = new Set<string>();
  const addPossibleTitle = (teamId: string, seasonId: string): void => {
    const key = rowKey({ teamId, seasonId });
    if (champions.has(key) || possible.has(key)) return;
    possible.add(key);
    const check = checkOf(teamId);
    check.isScoreKnown = false;
    widen(check.titles, 0, 1);
    widen(check.bonus, 0, TITLE_POINTS);
  };

  for (const row of rows) {
    const totals = totalsOf(row);
    if (totals.isStale) addOldSeason(checkOf(row.teamId), row, totals);

    const denied = findDeniedPlace(source, row);
    if (!denied) continue;
    const check = checkOf(row.teamId);
    check.deniedSeasons.add(row.seasonId);
    check.isScoreKnown = false;
    // The place can still be right: nobody decided it again. So the number says only
    // what the results do not deny, and the range goes up to the stored one.
    if (row.champion) {
      widen(check.titles, -1, 0);
      widen(check.bonus, -TITLE_POINTS, 0);
      if (!denied.winnerId) continue;
      widen(check.runnerUps, 0, 1);
      addPossibleTitle(denied.winnerId, row.seasonId);
    } else {
      if (row.runnerUp) widen(check.runnerUps, -1, 0);
      if (row.runnerUp) widen(check.bonus, -RUNNER_UP_POINTS, 0);
      addPossibleTitle(row.teamId, row.seasonId);
    }
  }
  return checks;
};

const share = (part: number, rest: number): number => (part + rest > 0 ? part / (part + rest) : 0);
const move = (value: number, by: FigureRange): FigureRange => ({
  low: value + by.low,
  high: value + by.high,
});
/** The share of `part` in both, from its worst case to its best. */
const shareRange = (part: FigureRange, rest: FigureRange): FigureRange => ({
  low: share(part.low, rest.high),
  high: share(part.high, rest.low),
});
const isWide = ({ low, high }: FigureRange): boolean => low !== high;

/** The figures as the results give them, and the ones that nobody can say now. */
export const correctCareer = (
  stored: CareerFigures,
  check: CareerCheck
): CareerFigures & { inReview?: CareerReview } => {
  const wins = move(stored.careerMatchWins, check.wins);
  const losses = move(stored.careerMatchLosses, check.losses);
  const gameWins = move(stored.careerGameWins, check.gameWins);
  const gameLosses = move(stored.careerGameLosses, check.gameLosses);
  const titles = move(stored.championships, check.titles);
  const runnerUps = move(stored.runnerUps, check.runnerUps);
  const matches = Math.max(1, stored.careerMatchWins + stored.careerMatchLosses);

  const inReview: CareerReview = {};
  if (!check.isRecordKnown) {
    const sweeps = (stored.careerSweepRate / 100) * matches;
    const doubt = check.doubtfulMatches;
    inReview.careerMatchWins = wins;
    inReview.careerWinPercentage = shareRange(wins, losses);
    inReview.careerSweepRate = {
      low: (100 * Math.max(0, sweeps - doubt)) / Math.max(1, wins.high + losses.high),
      high: Math.min(100, (100 * (sweeps + doubt)) / Math.max(1, wins.low + losses.low)),
    };
    // It is the average of the opponents' divisions: only other opponents move it.
    inReview.careerSos = move(stored.careerSos, { low: -doubt / matches, high: doubt / matches });
  }
  if (!check.areGamesKnown) {
    inReview.careerGameWins = gameWins;
    inReview.careerGameWinPercentage = shareRange(gameWins, gameLosses);
  }
  if (!check.isScoreKnown) {
    inReview.careerPowerScore = {
      low: stored.careerPowerScore + check.seasonScores.low / matches + check.bonus.low,
      high: stored.careerPowerScore + check.seasonScores.high / matches + check.bonus.high,
    };
  }
  if (isWide(titles)) inReview.championships = titles;
  if (isWide(runnerUps)) inReview.runnerUps = runnerUps;

  return {
    ...stored,
    ...(check.isRecordKnown && { careerMatchWins: wins.low, careerMatchLosses: losses.low }),
    ...(check.areGamesKnown && { careerGameWins: gameWins.low, careerGameLosses: gameLosses.low }),
    championships: titles.low,
    runnerUps: runnerUps.low,
    ...(Object.keys(inReview).length > 0 && { inReview }),
  };
};

/** One row of the career table, corrected. */
const correctRanking = (ranking: CareerRanking, check: CareerCheck): CareerRanking => {
  const figures = correctCareer(ranking, check);
  return {
    ...ranking,
    ...figures,
    careerWinPercentage: share(figures.careerMatchWins, figures.careerMatchLosses),
    careerGameWinPercentage: share(figures.careerGameWins, figures.careerGameLosses),
  };
};

/** The stored season records of one team in a few words, to see if two reads hold the same. */
export const seasonRecordsKey = (
  rows: readonly Omit<RecordSeasonStat, 'teamId' | 'powerScore' | 'divisionName'>[]
): string =>
  rows
    .map((row) =>
      [
        row.seasonId,
        row.matchWins,
        row.matchLosses,
        row.gameWins,
        row.gameLosses,
        Number(row.champion),
        Number(row.runnerUp ?? false),
      ].join(' ')
    )
    .sort()
    .join('|');

/**
 * The rows of the career table (a read with too few results to check them), corrected
 * from the results that the Record Book reads. The two reads can be of different ages, so
 * a row is corrected only while both hold the same season records of the team: a record
 * that was put right in between would be corrected twice.
 */
export const correctRankings = (
  rankings: CareerRanking[],
  source: RecordBookSource
): CareerRanking[] => {
  const checks = checkCareers(source);
  if (checks.size === 0) return rankings;
  return rankings.map((ranking) => {
    const check = checks.get(ranking.teamId);
    const records = source.seasonStats.filter((row) => row.teamId === ranking.teamId);
    if (!check || ranking.seasonRecords !== seasonRecordsKey(records)) return ranking;
    return correctRanking(ranking, check);
  });
};

/**
 * True for a season's Power Score that is older than the results: the season chart leaves
 * it out. A score that is not the one of this read was put right in between, so it stays.
 */
export const findOldScores = (source: RecordBookSource) => {
  const totalsOf = checkTotals(source);
  const old = new Map(
    closedRows(source)
      .filter((row) => totalsOf(row).isStale)
      .map((row) => [rowKey(row), row.powerScore])
  );
  return (teamId: string, seasonId: string, powerScore: number | null): boolean =>
    powerScore !== null && old.get(rowKey({ teamId, seasonId })) === powerScore;
};
