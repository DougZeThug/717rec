import { describe, expect, it } from 'vitest';

import type { CareerRanking } from '@/types/career';
import type { RecordBookSource, RecordSeasonStat } from '@/utils/history/recordBook';

import { checkCareers, correctRankings, findOldScores, seasonRecords } from '../careerCheck';

/**
 * Two closed seasons and one that runs. In Fall, the Aces beat the Bulls 2–1 and the
 * Chips 2–0, and win the final against the Bulls: 3–0. Every test corrects a result and
 * leaves the season records as they were stored.
 */
type Game = [id: string, one: string, two: string, games: [number, number]];
const FALL: Game[] = [
  ['f1', 'aces', 'bulls', [2, 1]],
  ['f2', 'aces', 'chips', [2, 0]],
  ['f3', 'bulls', 'chips', [2, 1]],
];
const SPRING: Game[] = [
  ['s1', 'aces', 'chips', [2, 1]],
  ['s2', 'bulls', 'aces', [2, 0]],
];
const FINAL: Game = ['final', 'aces', 'bulls', [2, 0]];

const winnerOf = ([, one, two, [a, b]]: Game) => {
  if (a === b) return null;
  return a > b ? one : two;
};
const regular = (seasonId: string, games: Game[]) =>
  games.map((game) => ({
    id: game[0],
    seasonId,
    date: null,
    team1Id: game[1],
    team2Id: game[2],
    winnerId: winnerOf(game),
    isLevel: game[3][0] > 0 && game[3][0] === game[3][1],
    games: game[3],
  }));
const finals = (game: Game) => ({
  id: game[0],
  bracketId: 'bracket',
  round: 1,
  position: 1,
  matchType: 'finals',
  team1Id: game[1],
  team2Id: game[2],
  winnerId: winnerOf(game),
  games: game[3],
});
const stat = (
  teamId: string,
  seasonId: string,
  [matchWins, matchLosses, gameWins, gameLosses]: [number, number, number, number],
  powerScore: number,
  more: Partial<RecordSeasonStat> = {}
): RecordSeasonStat => ({
  teamId,
  seasonId,
  matchWins,
  matchLosses,
  gameWins,
  gameLosses,
  powerScore,
  champion: false,
  runnerUp: false,
  divisionName: 'Competitive',
  ...more,
});

const STATS = [
  stat('aces', 'fall', [3, 0, 6, 1], 0.8, { champion: true }),
  stat('bulls', 'fall', [1, 2, 3, 5], 0.6, { runnerUp: true }),
  stat('chips', 'fall', [0, 2, 1, 4], 0.3),
  stat('aces', 'spring', [1, 1, 2, 3], 0.5),
  stat('bulls', 'spring', [1, 0, 2, 0], 0.7),
  stat('chips', 'spring', [0, 1, 1, 2], 0.3),
];

const leagueOf = ({
  fall = FALL,
  spring = SPRING,
  final = FINAL,
  stats = STATS,
  active = '',
}: {
  fall?: Game[];
  spring?: Game[];
  final?: Game;
  stats?: RecordSeasonStat[];
  active?: string;
} = {}): RecordBookSource => ({
  seasons: ['spring', 'fall'].map((id) => ({
    id,
    name: id,
    startDate: null,
    endDate: null,
    isActive: id === active,
    playoffsActive: false,
  })),
  teams: [],
  seasonStats: stats,
  regularMatches: [...regular('fall', fall), ...regular('spring', spring)],
  playoffMatches: [finals(final)],
  brackets: [{ id: 'bracket', seasonId: 'fall', format: 'Double Elimination' }],
});

/** The career rows as the table's own read adds them up from the stored records. */
const rowsOf = (stats: RecordSeasonStat[] = STATS): CareerRanking[] =>
  ['aces', 'bulls', 'chips'].map((teamId) => {
    const mine = stats.filter((row) => row.teamId === teamId);
    const sum = (key: 'matchWins' | 'matchLosses' | 'gameWins' | 'gameLosses') =>
      mine.reduce((total, row) => total + row[key], 0);
    const [wins, losses, won, lost] = [
      sum('matchWins'),
      sum('matchLosses'),
      sum('gameWins'),
      sum('gameLosses'),
    ];
    return {
      teamId,
      teamName: teamId,
      careerMatchWins: wins,
      careerMatchLosses: losses,
      careerWinPercentage: wins / (wins + losses),
      careerGameWins: won,
      careerGameLosses: lost,
      careerGameWinPercentage: won / (won + lost),
      careerPlayoffWins: 0,
      careerPlayoffLosses: 0,
      careerPlayoffWinPercentage: 0,
      championships: mine.filter((row) => row.champion).length,
      runnerUps: mine.filter((row) => row.runnerUp).length,
      careerSweepRate: 20,
      careerClutchWinPct: 0,
      careerClutchGame3s: 0,
      careerPowerScore: 60,
      careerSos: 0.8,
      playoffFinishes: 0,
      seasonRecords: seasonRecords(mine),
    };
  });

const change = (games: Game[], id: string, score: [number, number]): Game[] =>
  games.map((game) => (game[0] === id ? [game[0], game[1], game[2], score] : game));
const corrected = (league: RecordBookSource, rows = rowsOf(league.seasonStats)) =>
  Object.fromEntries(correctRankings(rows, league).map((row) => [row.teamId, row]));

describe('careers checked against the results', () => {
  it('changes nothing while every record agrees with its results', () => {
    const rows = rowsOf();
    expect(checkCareers(leagueOf()).size).toBe(0);
    expect(correctRankings(rows, leagueOf())).toBe(rows);
  });

  it('counts a corrected result again for both teams, and keeps the title and the other season', () => {
    const { aces, bulls, chips } = corrected(leagueOf({ fall: change(FALL, 'f1', [0, 2]) }));

    expect(aces).toMatchObject({
      careerMatchWins: 3,
      careerMatchLosses: 2,
      careerWinPercentage: 0.6,
      careerGameWins: 6,
      careerGameLosses: 5,
      championships: 1,
    });
    expect(bulls).toMatchObject({ careerMatchWins: 3, careerMatchLosses: 1, runnerUps: 1 });
    // Only the Power Score cannot be worked out here. The schedule did not change.
    expect(Object.keys(aces.inReview ?? {})).toEqual(['careerPowerScore']);
    expect(Object.keys(bulls.inReview ?? {})).toEqual(['careerPowerScore']);
    expect(chips.inReview).toBeUndefined();
  });

  it('says how far the Power Score can move, and on which side', () => {
    const { aces, bulls } = corrected(leagueOf({ fall: change(FALL, 'f1', [0, 2]) }));
    // One of the five matches turned to a loss: at most 3/5 of a season of 3 matches.
    expect(aces.inReview?.careerPowerScore?.high).toBeCloseTo(60);
    expect(aces.inReview?.careerPowerScore?.low).toBeCloseTo(60 - (100 * (3 / 5) * 3) / 5);
    expect(bulls.inReview?.careerPowerScore?.low).toBeCloseTo(60);
    expect(bulls.inReview?.careerPowerScore?.high).toBeGreaterThan(60);
  });

  it('adds up corrections of two seasons', () => {
    const { aces } = corrected(
      leagueOf({ fall: change(FALL, 'f1', [1, 2]), spring: change(SPRING, 's2', [1, 2]) })
    );
    expect(aces).toMatchObject({ careerMatchWins: 4, careerMatchLosses: 1 });
  });

  it('holds only the Power Score when the games change and the winner does not', () => {
    const { aces } = corrected(leagueOf({ fall: change(FALL, 'f1', [2, 0]) }));
    expect(aces).toMatchObject({ careerMatchWins: 4, careerGameWins: 8, careerGameLosses: 3 });
    expect(Object.keys(aces.inReview ?? {})).toEqual(['careerPowerScore']);
  });

  it('puts the record under review when the results deny it and do not give it', () => {
    // One result is gone, and one more is a loss now.
    const fall = change(FALL, 'f1', [0, 2]).filter(([id]) => id !== 'f2');
    const { aces } = corrected(leagueOf({ fall }));
    expect(aces.inReview?.careerMatchWins).toEqual({ low: 2, high: 3 });
    const share = aces.inReview?.careerWinPercentage;
    expect(share?.low).toBeCloseTo(2 / 5);
    expect(share?.high).toBeCloseTo(3 / 5);
    expect(aces.inReview?.careerGameWins).toBeDefined();
    expect(aces.inReview?.careerSweepRate).toBeDefined();
    expect(aces.inReview?.careerSos).toBeDefined();
  });

  it('puts the record under review when a win was corrected to a tie', () => {
    const { aces } = corrected(leagueOf({ fall: change(FALL, 'f1', [1, 1]) }));
    expect(aces.inReview?.careerMatchWins).toEqual({ low: 3, high: 4 });
  });

  it('leaves a record alone when results are only missing', () => {
    expect(checkCareers(leagueOf({ fall: [] })).size).toBe(0);
  });

  it('drops a title that the last final denies, and gives it to nobody', () => {
    const { aces, bulls, chips } = corrected(
      leagueOf({ final: ['final', 'aces', 'bulls', [0, 2]] })
    );
    expect(aces).toMatchObject({ careerMatchWins: 3, championships: 0, runnerUps: 0 });
    expect(aces.inReview?.championships).toEqual({ low: 0, high: 1 });
    // The Bulls can be champions now, and are not second any more.
    expect(bulls).toMatchObject({ careerMatchWins: 3, championships: 0, runnerUps: 0 });
    expect(bulls.inReview?.championships).toEqual({ low: 0, high: 1 });
    expect(bulls.inReview?.runnerUps).toEqual({ low: 0, high: 1 });
    expect(bulls.inReview?.careerPowerScore?.high).toBeGreaterThan(60 + 7);
    expect(chips.inReview).toBeUndefined();
  });

  it('keeps an older title when the last one is denied', () => {
    const stats = STATS.map((row) =>
      row.teamId === 'aces' && row.seasonId === 'spring' ? { ...row, champion: true } : row
    );
    const { aces } = corrected(leagueOf({ stats, final: ['final', 'aces', 'bulls', [0, 2]] }));
    expect(aces.championships).toBe(1);
  });

  it('gives the winner of the last final one possible title, also when it was not second', () => {
    const stats = STATS.map((row) => ({ ...row, runnerUp: false }));
    const { bulls } = corrected(leagueOf({ stats, final: ['final', 'aces', 'bulls', [0, 2]] }));
    expect(bulls.inReview?.championships).toEqual({ low: 0, high: 1 });
  });

  it('gives no second title to a team that the records call champion already', () => {
    const stats = STATS.map((row) =>
      row.teamId === 'bulls' && row.seasonId === 'fall' ? { ...row, champion: true } : row
    );
    const { bulls } = corrected(leagueOf({ stats, final: ['final', 'aces', 'bulls', [0, 2]] }));
    expect(bulls.championships).toBe(1);
    expect(bulls.inReview?.championships).toBeUndefined();
  });

  it('does not check a season that still runs', () => {
    const league = leagueOf({ fall: change(FALL, 'f1', [0, 2]), active: 'fall' });
    expect(checkCareers(league).size).toBe(0);
  });

  it('does not correct a record twice when the league put it right in between', () => {
    const league = leagueOf({ fall: change(FALL, 'f1', [0, 2]) });
    // The table was read after the season records were made again; the results are older.
    const repaired = STATS.map((row) => {
      if (row.seasonId !== 'fall') return row;
      if (row.teamId === 'aces') return { ...row, matchWins: 2, matchLosses: 1 };
      if (row.teamId === 'bulls') return { ...row, matchWins: 2, matchLosses: 1 };
      return row;
    });
    const { aces, bulls } = corrected(league, rowsOf(repaired));
    expect(aces).toMatchObject({ careerMatchWins: 3, careerMatchLosses: 2 });
    expect(aces.inReview).toBeUndefined();
    expect(bulls).toMatchObject({ careerMatchWins: 3, careerMatchLosses: 1 });
  });

  it('does not use a check from before the stored place was put right', () => {
    const withPlace = (playoffRank: number) =>
      STATS.map((row) => (row.champion ? { ...row, playoffRank } : row));
    const league = leagueOf({ stats: withPlace(1), final: ['final', 'aces', 'bulls', [0, 2]] });
    expect(corrected(league).aces.inReview?.championships).toEqual({ low: 0, high: 1 });
    expect(corrected(league, rowsOf(withPlace(2))).aces.inReview).toBeUndefined();
  });

  it('holds the Power Score when a season without one can have one now', () => {
    // A season of one tie has no score. The tie is a win of the Aces now.
    const tied = STATS.filter(({ seasonId }) => seasonId === 'fall').concat(
      ['aces', 'chips'].map((team) => ({
        ...stat(team, 'spring', [0, 0, 1, 1], 0),
        powerScore: null,
      }))
    );
    const { aces, chips } = corrected(
      leagueOf({ stats: tied, spring: [['s1', 'aces', 'chips', [2, 0]]] })
    );
    for (const { inReview } of [aces, chips]) {
      expect(inReview?.careerMatchWins).toBeDefined();
      expect(inReview?.careerPowerScore?.low).toBeLessThan(60);
      expect(inReview?.careerPowerScore?.high).toBeGreaterThan(60);
    }
  });

  it('keeps the Power Score when the corrected season was never rated', () => {
    const unrated = STATS.map((row) =>
      row.seasonId === 'fall' ? { ...row, powerScore: null } : row
    );
    const { aces } = corrected(leagueOf({ stats: unrated, fall: change(FALL, 'f1', [0, 2]) }));
    expect(aces).toMatchObject({ careerMatchWins: 3, careerPowerScore: 60 });
    expect(aces.inReview).toBeUndefined();
  });

  it('keeps the correction while the season that runs changes between the two reads', () => {
    const runs = (wins: number) => stat('aces', 'winter', [wins, 0, wins * 2, 0], 0.9);
    const league = leagueOf({ fall: change(FALL, 'f1', [0, 2]), stats: [...STATS, runs(1)] });
    league.seasons = [...league.seasons, { ...league.seasons[0], id: 'winter', isActive: true }];
    const { aces } = corrected(league, rowsOf([...STATS, runs(2)]));
    // Four stored wins and the two of tonight, less the one that was corrected.
    expect(aces).toMatchObject({ careerMatchWins: 5, careerMatchLosses: 2 });
  });

  it('holds the record of a team with a gap that a corrected match can reach', () => {
    // The Aces lost their win over the Bulls. f3 is not stored, so the Bulls have one win in
    // their results, as in their record: alone they prove nothing.
    const gap = change(FALL, 'f1', [0, 2]).filter(([id]) => id !== 'f3');
    const league = leagueOf({ fall: gap });
    const { aces, bulls, chips } = corrected(league);
    expect(aces).toMatchObject({ careerMatchWins: 3, careerMatchLosses: 2 });
    expect(bulls.inReview?.careerMatchWins).toEqual({ low: 2, high: 3 });
    // The Chips have the same gap, but did not beat the Aces.
    expect(chips.inReview).toBeUndefined();
  });

  it('holds it too when the other team won the corrected match', () => {
    // The Chips won f3 after all, and f1, a loss of the Bulls, is not stored.
    const gap = change(FALL, 'f3', [0, 2]).filter(([id]) => id !== 'f1');
    const { aces, bulls, chips } = corrected(leagueOf({ fall: gap }));
    expect(chips).toMatchObject({ careerMatchWins: 1, careerMatchLosses: 2 });
    expect(bulls.inReview?.careerMatchWins).toEqual({ low: 1, high: 2 });
    expect(aces.inReview).toBeUndefined();
  });

  it('trusts a stored first place without the flag of the champion', () => {
    const stats = STATS.map((row) => (row.champion ? { ...row, champion: false } : row));
    expect(checkCareers(leagueOf({ stats })).has('aces')).toBe(true);
    const ranked = stats.map((row) =>
      row.teamId === 'aces' && row.seasonId === 'fall' ? { ...row, playoffRank: 1 } : row
    );
    expect(checkCareers(leagueOf({ stats: ranked })).size).toBe(0);
  });
});

/** The rows of a league that the page of one team reads. */
const ownRows = (league: RecordBookSource, teamId: string): RecordBookSource => {
  const isMine = (match: { team1Id: string | null; team2Id: string | null }) =>
    match.team1Id === teamId || match.team2Id === teamId;
  return {
    ...league,
    seasonStats: league.seasonStats.filter((row) => row.teamId === teamId),
    regularMatches: league.regularMatches.filter(isMine),
    playoffMatches: league.playoffMatches.filter(isMine),
  };
};

describe('one career, from the whole league or from the rows of the team', () => {
  it('gives the same figures, and holds no more, for any mix of corrections', () => {
    // A fixed row of numbers: a failure comes back on the next run.
    let seed = 11;
    const pick = (count: number) => {
      seed = (seed * 16807) % 2147483647;
      return seed % count;
    };
    const scores: [number, number][] = [
      [2, 0],
      [2, 1],
      [1, 2],
      [0, 2],
      [1, 1],
    ];
    const mix = (games: Game[]): Game[] =>
      games.flatMap((game): Game[] => {
        const roll = pick(10);
        if (roll === 0) return [];
        return [roll < 6 ? game : [game[0], game[1], game[2], scores[pick(scores.length)]]];
      });
    let changed = 0;
    for (let run = 0; run < 400; run += 1) {
      const fall = mix(FALL);
      const spring = mix(SPRING);
      const isGap = (games: Game[], all_: Game[]) =>
        games.filter((game) => winnerOf(game) !== null).length < all_.length;
      // A team whose results have a gap proves nothing alone. The league's rows can still
      // hold a figure of it, so the pages take their answer (useTeamTotalsComputed).
      const hasGap = isGap(fall, FALL) || isGap(spring, SPRING);
      const league = leagueOf({
        fall,
        spring,
        final: pick(2) === 0 ? ['final', 'aces', 'bulls', [1, 2]] : FINAL,
      });
      const rows = rowsOf();
      const all = corrected(league, rows);
      for (const row of rows) {
        const [alone] = correctRankings([row], ownRows(league, row.teamId));
        const whole = all[row.teamId];
        if (whole !== row) changed += 1;
        const held = Object.keys(whole.inReview ?? {});
        if (hasGap) {
          expect(held).toEqual(expect.arrayContaining(Object.keys(alone.inReview ?? {})));
          continue;
        }
        // How far a score can move depends on the other teams of its season. That a score
        // is held does not.
        expect({ ...alone, inReview: Object.keys(alone.inReview ?? {}) }).toEqual({
          ...whole,
          inReview: held,
        });
      }
    }
    expect(changed).toBeGreaterThan(300);
  });
});

describe('the scores that the season chart leaves out', () => {
  it('are the stored ones of a corrected season, and no newer one', () => {
    const isOld = findOldScores(leagueOf({ fall: change(FALL, 'f1', [0, 2]) }));
    expect(isOld('aces', 'fall', 0.8)).toBe(true);
    expect(isOld('bulls', 'fall', 0.6)).toBe(true);
    expect(isOld('chips', 'fall', 0.3)).toBe(false);
    expect(isOld('aces', 'spring', 0.5)).toBe(false);
    expect(isOld('aces', 'fall', 0.7)).toBe(false);
    expect(isOld('aces', 'fall', null)).toBe(false);
  });
});
