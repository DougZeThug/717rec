import type { Ranking } from '@/types';
import type { CareerFigure, CareerRanking } from '@/types/career';
import { hasCertainPlace, rangeOf } from '@/utils/career/careerReview';
import {
  EMPTY_LEAGUE_MATCH_STATS,
  type LeagueTeamMatchStats,
} from '@/utils/teamDetailsUtils/leagueMatchStats';

/**
 * The league-wide numbers each report card grade is ranked against.
 *
 * Only teams there is something to measure are in them — see `isGradeable` for
 * the season and `isCareerGradeable` for the career.
 *
 * Both the team's own card (`useTeamReportCard`) and the GPA leaderboard
 * (`useAllTeamReportCards`) grade against these. They used to build them
 * separately, which is how the two came to show different GPAs for the same
 * team — see B-36 in `docs/product-description/bug-triage.md`. Building them
 * in one place means they cannot disagree again.
 */
export interface GradePopulations {
  powerScores: number[];
  winPcts: number[];
  /**
   * Only the teams with a recorded strength of schedule, so this list can be
   * shorter than powerScores — see `GradeableSeasonTeam`.
   */
  sos: number[];
  gameWinPcts: number[];
  sweepRates: number[];
  /**
   * Only the teams that have played a deciding third game. A team with none has
   * no clutch rate at all, so it is left **out** of the population rather than
   * counted as a zero — which would drag every other team's rank down. This
   * list is therefore usually shorter than the five above it.
   */
  clutchRates: number[];
}

/**
 * The only fields `collectSeasonPopulations` reads off a standings row.
 *
 * Narrower than `Ranking` on purpose: the weekly recap grades rows read from
 * `power_score_snapshots`, which have no head-to-head map and no close-match
 * count. Asking for the full `Ranking` would have meant faking those two,
 * inventing data to satisfy a type.
 */
export type GradeableSeasonTeam = Pick<
  Ranking,
  'teamId' | 'powerScore' | 'winPercentage' | 'gameWinPercentage'
> & {
  /**
   * `null` when no strength of schedule was recorded. Live standings always
   * carry one (`useTeamRankings` defaults it), but a week's snapshot row can
   * leave it empty, and 0.5 is a placeholder rather than a schedule the team
   * faced — the same reason `isGradeable` exists.
   */
  sos: number | null;
};

/**
 * Whether a team can be graded at all.
 *
 * A team with no power score has **no rating**, not a rating of zero — the
 * standings render "—" for it, never a number. It has either played nothing to
 * measure, or withdrawn to the Hidden division, which the rest of the app skips
 * (`src/utils/teamGrouping.ts`). Its win rate and game rate are 0/0 rather than
 * measured zeroes, and its strength of schedule is a hardcoded 0.5 default
 * (`useTeamRankings.ts`) rather than a schedule it faced.
 *
 * Counting such a team as a zero did two wrong things at once: it gave that team
 * a grade it had not earned, and — because the grades are percentiles — it
 * padded the population with artificial low values, so **every other team's
 * grade came out better than it was**. Raised in review of the B-36 fix.
 */
export const isGradeable = (team: Pick<Ranking, 'powerScore'>): boolean =>
  team.powerScore !== null && team.powerScore !== undefined;

/**
 * Whether a team can be graded on its career.
 *
 * The career twin of `isGradeable`, and it asks a different question because the
 * career table has no "no rating" value to read: a team that has never played
 * gets a career power score of **0**, not null (`calculateCareerPowerScore.ts`,
 * so it sits at the foot of the table rather than mid-pack). Counting career
 * matches is what tells the two apart. Everything else about such a team is
 * unmeasured too: its win and game rates are 0/0, and its strength of schedule
 * is a default rather than a schedule it faced.
 *
 * Without this the career card did both wrong things `isGradeable` was added to
 * stop — handed six grades to a team that has never thrown a bag, and padded
 * the population with a 0 at the very bottom, so **every real team's percentile
 * came out better than it was**.
 */
export const isCareerGradeable = (
  team: Pick<CareerRanking, 'careerMatchWins' | 'careerMatchLosses'>
): boolean => team.careerMatchWins + team.careerMatchLosses > 0;

const emptyPopulations = (): GradePopulations => ({
  powerScores: [],
  winPcts: [],
  sos: [],
  gameWinPcts: [],
  sweepRates: [],
  clutchRates: [],
});

/**
 * Season populations, from the standings rows and the league's match statistics.
 *
 * One pass builds all six. Before, each list took a pass of its own over the
 * rankings, and the clutch list took three more on top of that — eight in all,
 * duplicated in both report card hooks.
 */
export const collectSeasonPopulations = (
  rankings: readonly GradeableSeasonTeam[],
  matchStats: Map<string, LeagueTeamMatchStats>
): GradePopulations => {
  const populations = emptyPopulations();

  for (const team of rankings) {
    if (!isGradeable(team)) continue;

    const measured = matchStats.get(team.teamId);
    const stats = measured ?? EMPTY_LEAGUE_MATCH_STATS;

    // Safe to assert: isGradeable above has ruled out null and undefined.
    populations.powerScores.push(team.powerScore as number);
    populations.winPcts.push(team.winPercentage);
    populations.gameWinPcts.push(team.gameWinPercentage);

    // No match stats means no sweep rate was measured, so it is left out
    // rather than counted as a zero. Live report cards build the stats from
    // every league match and never hit this; a weekly recap reads only the
    // `matches` table, so an archived season can leave a rated team out.
    if (measured) {
      populations.sweepRates.push(measured.sweepRate);
    }

    // Left out rather than defaulted, for the same reason as clutchRates
    // below. Live standings never hit this; a week snapshot can.
    if (team.sos !== null) {
      populations.sos.push(team.sos);
    }

    if (stats.game3Matches > 0) {
      populations.clutchRates.push(stats.clutchWinPct);
    }
  }

  return populations;
};

/**
 * A career figure to grade, or null while nobody can say how many teams it is ahead of:
 * it is under review itself, or another team's can be on either side of it.
 */
export const gradedCareerFigure = (
  team: CareerRanking,
  careerRankings: readonly CareerRanking[],
  figure: CareerFigure
): number | null => (hasCertainPlace(team, careerRankings, figure) ? team[figure] : null);

/**
 * Career populations, straight off the career ranking rows. Career sweep and
 * clutch figures are already counted per team by `useCareerRankings`, so there
 * is no match list to consult here.
 *
 * Only teams that have played a career match are in them — see
 * `isCareerGradeable`. A figure under review counts with the least it can be, as in
 * `useLeaguePercentiles`: left out, it would lift every team that is behind it.
 */
export const collectCareerPopulations = (
  careerRankings: readonly CareerRanking[]
): GradePopulations => {
  const populations = emptyPopulations();

  for (const team of careerRankings) {
    if (!isCareerGradeable(team)) continue;

    const add = (population: number[], figure: CareerFigure) => {
      population.push(rangeOf(team, figure).low);
    };
    add(populations.powerScores, 'careerPowerScore');
    add(populations.winPcts, 'careerWinPercentage');
    add(populations.sos, 'careerSos');
    add(populations.gameWinPcts, 'careerGameWinPercentage');
    add(populations.sweepRates, 'careerSweepRate');

    if (team.careerClutchGame3s > 0) {
      populations.clutchRates.push(team.careerClutchWinPct);
    }
  }

  return populations;
};
