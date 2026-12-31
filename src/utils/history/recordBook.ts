/**
 * The League Record Book (History page): four all-time records worked out
 * from the league's own stored results. Pure functions; the reads live in
 * src/services/history/RecordBookService.ts. Definitions, scope and the
 * records left out are in docs/product-description/history/past-seasons.md.
 *
 * Every record keeps ALL joint holders and compares the stored values, never
 * a rounded display value. Teams are matched by id; the name shown is the
 * team's current name.
 */
import { playoffGroup } from '@/utils/playoffs/playoffGroup';

import { isDecided } from './isDecided';
import { findDeniedPlace, verifiedStats } from './verifiedTitles';
import { checkTotals, scoreRange } from './verifiedTotals';

export interface RecordSeason {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  isActive: boolean;
  /**
   * True while the playoffs are open. A partial archive sets is_active false
   * but keeps this true, and the season's scores can still move.
   */
  playoffsActive: boolean;
}

interface RecordTeam {
  id: string;
  name: string;
  /** The team's mark (logo_url, else image_url). */
  logoUrl?: string | null;
}

/** Every team by id. */
export type TeamLookup = ReadonlyMap<string, Omit<RecordTeam, 'id'>>;

/** One team_season_stats row (one team in one season). */
export interface RecordSeasonStat {
  teamId: string;
  seasonId: string;
  champion: boolean;
  /** Only for the career figures, which count second places too. */
  runnerUp?: boolean;
  /** The stored place. A 1 is a title too, also without the champion's flag. */
  playoffRank?: number | null;
  /** Stored 0-1 scale. Null: the team had no rated match that season. */
  powerScore: number | null;
  matchWins: number;
  matchLosses: number;
  /** The division stored for that season, as stored ("Intermediate High"). */
  divisionName: string | null;
  gameWins: number;
  gameLosses: number;
}

/** The games that team 1 and team 2 won. Null: not stored. */
export type MatchGames = readonly [number, number] | null;

/** A completed regular-season match (matches or matches_archive). */
export interface RecordRegularMatch {
  id: string;
  seasonId: string | null;
  date: string | null;
  team1Id: string | null;
  team2Id: string | null;
  /** Null: a tie (completed with no winner). */
  winnerId: string | null;
  /** The stored games say so too: level, and not 0–0. Without it, "no winner" can be a lost score. */
  isLevel?: boolean;
  games?: MatchGames;
}

/** A playoff_matches row. Its season comes from its bracket. */
export interface RecordPlayoffMatch {
  id: string;
  bracketId: string | null;
  round: number | null;
  position: number | null;
  /** 'winners', 'losers' or 'finals' (a reset final is finals round 2). */
  matchType: string | null;
  team1Id: string | null;
  team2Id: string | null;
  winnerId: string | null;
  games?: MatchGames;
}

interface RecordBracket {
  id: string;
  seasonId: string | null;
  /** As stored. Only a double elimination bracket can deny a stored title. */
  format?: string | null;
}

/** What the Record Book service reads. */
export interface RecordBookSource {
  seasons: RecordSeason[];
  teams: RecordTeam[];
  seasonStats: RecordSeasonStat[];
  regularMatches: RecordRegularMatch[];
  playoffMatches: RecordPlayoffMatch[];
  brackets: RecordBracket[];
}

/** One team's career record, from the career rankings (Hidden teams included). */
export interface RecordCareerWins {
  teamId: string;
  wins: number;
  losses: number;
  /** Only when a corrected result leaves the wins unknown: the most that they can be. */
  mostWins?: number;
}

export interface TeamRef {
  teamId: string;
  /** Current name; "Unknown team" when the team row is gone. */
  teamName: string;
  /** False when no team row exists, so there is no page to link to. */
  hasPage: boolean;
  /** Null when the team has no mark (or no row): the initials show instead. */
  logoUrl: string | null;
}

export interface TitlesHolder extends TeamRef {
  firstSeasonName: string;
  latestSeasonName: string;
}

export interface CareerWinsHolder extends TeamRef {
  losses: number;
}

export type StreakPart = 'regular' | 'playoffs' | 'both';

/** One match in a streak holder's season, in the order the record counts it. */
export interface StreakSeasonGame {
  matchId: string;
  /** The opponent's current name. */
  opponentName: string;
  won: boolean;
  /** The stored date of a regular-season match. A playoff match has none. */
  date: string | null;
  playoff: boolean;
  /** One of the wins in the record run. */
  inRun: boolean;
}

export interface StreakHolder extends TeamRef {
  seasonId: string;
  seasonName: string;
  /** Which part of the season the run was played in. */
  part: StreakPart;
  /** Every decided match of the team's season, in order, the run marked. */
  games: StreakSeasonGame[];
}

export interface PowerScoreHolder extends TeamRef {
  seasonId: string;
  seasonName: string;
  wins: number;
  losses: number;
}

export interface LeagueRecord<Holder> {
  value: number;
  /** The holder leads for certain and can have up to this many. Missing: it has `value`. */
  mostValue?: number;
  holders: Holder[];
}

export interface RecordBook {
  titles: LeagueRecord<TitlesHolder> | null;
  /** No team is named: a title that the results put in doubt could make another one lead. */
  isTitlesInReview: boolean;
  /** Null until the career rankings arrive (they load on their own). */
  careerWins: LeagueRecord<CareerWinsHolder> | null;
  /** No team is named: one whose wins nobody can say now could have the most. */
  isCareerWinsInReview: boolean;
  streak: LeagueRecord<StreakHolder> | null;
  /** value is the STORED 0-1 score; show it x100 to one decimal. */
  powerScore: LeagueRecord<PowerScoreHolder> | null;
  /** No score is named: one whose season was corrected later could be the highest. */
  isPowerScoreInReview: boolean;
  coverage: {
    seasonCount: number;
    firstSeasonName: string | null;
    latestSeasonName: string | null;
    /** The first season with match results: the streak record starts there. */
    streakFirstSeasonName: string | null;
    completedSeasonCount: number;
  };
}

const UNKNOWN_TEAM = 'Unknown team';

const timeOf = (value: string | null | undefined): number => {
  if (!value) return 0;
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
};

/** Seasons oldest first (by start date, then name), the order every record reads. */
export const sortSeasons = (seasons: readonly RecordSeason[]): RecordSeason[] =>
  [...seasons].sort(
    (a, b) => timeOf(a.startDate) - timeOf(b.startDate) || a.name.localeCompare(b.name)
  );

/** Finished: not the active season, and its playoffs are closed. */
const isCompletedSeason = (season: RecordSeason): boolean =>
  !season.isActive && !season.playoffsActive;

export const makeTeamRef = (teams: TeamLookup, teamId: string): TeamRef => {
  const team = teams.get(teamId);
  return {
    teamId,
    teamName: team?.name ?? UNKNOWN_TEAM,
    hasPage: team !== undefined,
    logoUrl: team?.logoUrl ?? null,
  };
};

const byTeamName = (a: TeamRef, b: TeamRef): number =>
  a.teamName.localeCompare(b.teamName) || a.teamId.localeCompare(b.teamId);

// ── Most championships ──────────────────────────────────────────────────────

/**
 * Most titles: the count of seasons a team's stored row has the champion
 * flag (team_season_stats.champion), the same count as the Championships
 * number on a team's page. Every season counts, including one with only
 * totals and no match rows. A title that the season's own bracket denies is
 * left out before this (verifiedStats).
 */
export const computeMostTitles = (
  seasonStats: readonly RecordSeasonStat[],
  seasons: readonly RecordSeason[],
  teams: TeamLookup
): LeagueRecord<TitlesHolder> | null => {
  const seasonOrder = new Map(sortSeasons(seasons).map((season, index) => [season.id, index]));
  const seasonName = new Map(seasons.map((season) => [season.id, season.name]));
  const titlesByTeam = new Map<string, string[]>();

  for (const stat of seasonStats) {
    if (!stat.champion) continue;
    const list = titlesByTeam.get(stat.teamId) ?? [];
    list.push(stat.seasonId);
    titlesByTeam.set(stat.teamId, list);
  }

  let best = 0;
  for (const list of titlesByTeam.values()) best = Math.max(best, list.length);
  if (best === 0) return null;

  const holders: TitlesHolder[] = [];
  for (const [teamId, list] of titlesByTeam) {
    if (list.length !== best) continue;
    const ordered = [...list].sort((a, b) => (seasonOrder.get(a) ?? 0) - (seasonOrder.get(b) ?? 0));
    holders.push({
      ...makeTeamRef(teams, teamId),
      firstSeasonName: seasonName.get(ordered[0]) ?? 'Unknown season',
      latestSeasonName: seasonName.get(ordered[ordered.length - 1]) ?? 'Unknown season',
    });
  }
  return { value: best, holders: holders.sort(byTeamName) };
};

/**
 * Most titles, without the ones that the results deny. Such a title can still be the old
 * champion's, or belong to the team that won the last final now. The leader stands while
 * no other team can reach it with that title. Else nobody is named.
 */
const verifiedTitles = (
  source: RecordBookSource,
  seasons: readonly RecordSeason[],
  teams: TeamLookup,
  alsoDoubted: Parameters<typeof verifiedStats>[1]
): Pick<RecordBook, 'titles' | 'isTitlesInReview'> => {
  const { stats, doubted } = verifiedStats(source, alsoDoubted);
  const titles = computeMostTitles(stats, seasons, teams);
  // The seasons that a team with an open one can have won, each once.
  const seasonsOf = new Map<string, Set<string>>();
  for (const row of doubted) {
    for (const teamId of [row.teamId, findDeniedPlace(source, row)?.winnerId]) {
      if (!teamId) continue;
      const sure = stats
        .filter((stat) => stat.champion && stat.teamId === teamId)
        .map(({ seasonId }) => seasonId);
      // The winner of the final can be stored as a champion already.
      if (sure.includes(row.seasonId)) continue;
      const won = seasonsOf.get(teamId) ?? new Set(sure);
      seasonsOf.set(teamId, won.add(row.seasonId));
    }
  }
  const leaders = titles?.holders.map((holder) => holder.teamId) ?? [];
  const isTitlesInReview = [...seasonsOf].some(
    ([teamId, won]) =>
      won.size >= (titles?.value ?? 0) && !(leaders.length === 1 && leaders[0] === teamId)
  );
  if (!titles || isTitlesInReview) return { titles: null, isTitlesInReview };
  const most = seasonsOf.get(leaders[0])?.size ?? 0;
  return {
    titles: most > titles.value ? { ...titles, mostValue: most } : titles,
    isTitlesInReview,
  };
};

// ── Most career match wins ──────────────────────────────────────────────────

/**
 * Most career match wins: the career rankings' numbers (every season, regular
 * season and playoffs), with Hidden teams included. A team with no win is
 * never a holder.
 */
export const computeMostCareerWins = (
  careers: readonly RecordCareerWins[],
  teams: TeamLookup
): LeagueRecord<CareerWinsHolder> | null => {
  let best = 0;
  for (const career of careers) best = Math.max(best, career.wins);
  if (best === 0) return null;

  const holders = careers
    .filter((career) => career.wins === best)
    .map((career) => ({ ...makeTeamRef(teams, career.teamId), losses: career.losses }))
    .sort(byTeamName);
  return { value: best, holders };
};

/**
 * Most career wins among the teams whose wins are known. A team under review holds no
 * record, and when it could have the most, nobody does: the next team is not moved up.
 */
const verifiedCareerWins = (
  careers: readonly RecordCareerWins[],
  teams: TeamLookup
): Pick<RecordBook, 'careerWins' | 'isCareerWinsInReview'> => {
  const known = careers.filter((career) => career.mostWins === undefined);
  const careerWins = computeMostCareerWins(known, teams);
  const isCareerWinsInReview = careers.some(
    ({ mostWins }) => mostWins !== undefined && mostWins >= (careerWins?.value ?? 0)
  );
  return { careerWins: isCareerWinsInReview ? null : careerWins, isCareerWinsInReview };
};

// ── Longest winning streak within one season ───────────────────────────────

/** One decided match, from one team's side. */
interface StreakMatch {
  id: string;
  opponentId: string;
  won: boolean;
  date: string | null;
  playoff: boolean;
}

/**
 * One step of a team's season: one match, or the matches that share one
 * stored time with a loss among them (see collapseSameTime).
 */
interface StreakGame {
  won: boolean;
  matches: StreakMatch[];
}

/** The match from each side: [team id, that team's view of it]. */
const sides = (
  match: { id: string; team1Id: string; team2Id: string; winnerId: string },
  date: string | null,
  playoff: boolean
): Array<[string, StreakMatch]> =>
  [
    [match.team1Id, match.team2Id],
    [match.team2Id, match.team1Id],
  ].map(([teamId, opponentId]) => [
    teamId,
    { id: match.id, opponentId, won: match.winnerId === teamId, date, playoff },
  ]);

/**
 * One team's regular-season games in one season, with the same-time rule:
 * when the team won and lost matches that share one stored start time (an
 * old season stored only the night, not the slot), nobody can say which came
 * first. Those matches count as one loss: the wins on that time cannot add to
 * a run before it or after it. Wins that share a time with no loss all count
 * (their order does not matter). So a record never depends on a guessed order.
 */
const collapseSameTime = (games: readonly { time: number; match: StreakMatch }[]): StreakGame[] => {
  const out: StreakGame[] = [];
  let index = 0;
  while (index < games.length) {
    let end = index;
    while (end + 1 < games.length && games[end + 1].time === games[index].time) end += 1;
    const group = games.slice(index, end + 1).map((game) => game.match);
    if (group.some((match) => !match.won)) out.push({ won: false, matches: group });
    else out.push(...group.map((match) => ({ won: true, matches: [match] })));
    index = end + 1;
  }
  return out;
};

/**
 * Each team's games in each season, in the order they were played: the
 * regular season by date (see collapseSameTime for matches at one time),
 * then the playoffs (see PLAYOFF_GROUP_ORDER). A tie is never a game here:
 * like the Standings streak it neither breaks nor extends a run. A bye (a
 * playoff row with no opponent) is dropped: no one was beaten.
 */
const collectSeasonGames = (source: RecordBookSource): Map<string, StreakGame[]> => {
  const timed = new Map<string, { time: number; match: StreakMatch }[]>();
  const regular = source.regularMatches
    .filter((match) => match.seasonId)
    .sort((a, b) => timeOf(a.date) - timeOf(b.date) || a.id.localeCompare(b.id));
  for (const match of regular) {
    if (!isDecided(match)) continue;
    for (const [teamId, side] of sides(match, match.date, false)) {
      const key = `${teamId}|${match.seasonId as string}`;
      const list = timed.get(key) ?? [];
      list.push({ time: timeOf(match.date), match: side });
      timed.set(key, list);
    }
  }
  const games = new Map<string, StreakGame[]>();
  for (const [key, list] of timed) games.set(key, collapseSameTime(list));

  const bracketSeason = new Map(source.brackets.map((bracket) => [bracket.id, bracket.seasonId]));
  const playoffs = source.playoffMatches
    .map((match) => ({ match, seasonId: bracketSeason.get(match.bracketId ?? '') ?? null }))
    .filter((entry) => entry.seasonId)
    .sort(
      (a, b) =>
        playoffGroup(a.match.matchType) - playoffGroup(b.match.matchType) ||
        (a.match.round ?? 0) - (b.match.round ?? 0) ||
        (a.match.position ?? 0) - (b.match.position ?? 0) ||
        a.match.id.localeCompare(b.match.id)
    );
  for (const { match, seasonId } of playoffs) {
    if (!isDecided(match)) continue;
    for (const [teamId, side] of sides(match, null, true)) {
      const key = `${teamId}|${seasonId as string}`;
      const list = games.get(key) ?? [];
      list.push({ won: side.won, matches: [side] });
      games.set(key, list);
    }
  }

  return games;
};

const runPart = (sawRegular: boolean, sawPlayoff: boolean): StreakPart => {
  if (sawRegular && sawPlayoff) return 'both';
  return sawPlayoff ? 'playoffs' : 'regular';
};

interface LongestRun {
  length: number;
  part: StreakPart;
  /** Index of the run's last step in the season's games. */
  end: number;
}

/** The longest run of wins in one team's season (the first, when two tie), and where it was played. */
const longestRun = (games: readonly StreakGame[]): LongestRun => {
  let best: LongestRun = { length: 0, part: 'regular', end: -1 };
  let length = 0;
  let sawRegular = false;
  let sawPlayoff = false;

  games.forEach((game, index) => {
    if (!game.won) {
      length = 0;
      sawRegular = false;
      sawPlayoff = false;
      return;
    }
    length += 1;
    if (game.matches[0].playoff) sawPlayoff = true;
    else sawRegular = true;
    if (length > best.length) {
      best = { length, part: runPart(sawRegular, sawPlayoff), end: index };
    }
  });
  return best;
};

interface SeasonRun extends LongestRun {
  teamId: string;
  seasonId: string;
  games: StreakGame[];
}

const computeSeasonRuns = (source: RecordBookSource): SeasonRun[] => {
  const runs: SeasonRun[] = [];
  for (const [key, games] of collectSeasonGames(source)) {
    const run = longestRun(games);
    if (run.length === 0) continue;
    const [teamId, seasonId] = key.split('|');
    runs.push({ teamId, seasonId, games, ...run });
  }
  return runs;
};

/** A holder's season as a list: every match in order, the record run marked. */
const listSeasonGames = (run: SeasonRun, teams: TeamLookup): StreakSeasonGame[] =>
  run.games.flatMap((game, index) =>
    game.matches.map((match) => ({
      matchId: match.id,
      opponentName: teams.get(match.opponentId)?.name ?? UNKNOWN_TEAM,
      won: match.won,
      date: match.date,
      playoff: match.playoff,
      inRun: index > run.end - run.length && index <= run.end,
    }))
  );

// ── Highest season Power Score ─────────────────────────────────────────────

/**
 * Highest season Power Score: the stored team_season_stats.power_score of a
 * completed season (the active season, and a partly archived season whose
 * playoffs are still open, can still move). Joint holders share the same
 * STORED value; two scores that print the same to one decimal but differ when
 * stored are not joint. A Power Score weight save recomputes every season, so
 * the record is "under current weights".
 */
export const computeHighestSeasonPowerScore = (
  seasonStats: readonly RecordSeasonStat[],
  seasons: readonly RecordSeason[],
  teams: TeamLookup
): LeagueRecord<PowerScoreHolder> | null => {
  const completed = new Map(seasons.filter(isCompletedSeason).map((season) => [season.id, season]));
  const rows = seasonStats.filter(
    (stat): stat is RecordSeasonStat & { powerScore: number } =>
      stat.powerScore !== null && Number.isFinite(stat.powerScore) && completed.has(stat.seasonId)
  );
  if (rows.length === 0) return null;

  const best = Math.max(...rows.map((row) => row.powerScore));
  const seasonOrder = new Map(sortSeasons(seasons).map((season, index) => [season.id, index]));
  const holders = rows
    .filter((row) => row.powerScore === best)
    .sort(
      (a, b) =>
        (seasonOrder.get(a.seasonId) ?? 0) - (seasonOrder.get(b.seasonId) ?? 0) ||
        a.teamId.localeCompare(b.teamId)
    )
    .map((row) => ({
      ...makeTeamRef(teams, row.teamId),
      seasonId: row.seasonId,
      seasonName: completed.get(row.seasonId)?.name ?? 'Unknown season',
      wins: row.matchWins,
      losses: row.matchLosses,
    }));
  return { value: best, holders };
};

// ── The whole book ──────────────────────────────────────────────────────────

/**
 * The highest stored score among the seasons whose results still hold the
 * record. A stored score that a correction made old is no holder, and when it
 * could be the highest, nobody is: the next team is not moved up.
 */
const verifiedPowerScore = (
  source: RecordBookSource,
  seasons: readonly RecordSeason[],
  teams: TeamLookup,
  doubted: Parameters<typeof verifiedStats>[1]
): Pick<RecordBook, 'powerScore' | 'isPowerScoreInReview'> => {
  const completed = new Set(seasons.filter(isCompletedSeason).map((season) => season.id));
  const totalsOf = checkTotals(source, doubted);
  const rows = source.seasonStats
    .filter((row) => row.powerScore !== null && completed.has(row.seasonId))
    .map((row) => ({ row, totals: totalsOf(row) }));
  const powerScore = computeHighestSeasonPowerScore(
    rows.filter(({ totals }) => !totals.isStale).map(({ row }) => row),
    seasons,
    teams
  );
  const isPowerScoreInReview = rows.some(
    ({ row, totals }) =>
      totals.isStale && scoreRange(row, totals).high >= (powerScore?.value ?? -Infinity)
  );
  return { powerScore: isPowerScoreInReview ? null : powerScore, isPowerScoreInReview };
};

/**
 * All four records and the coverage lines under them. `careers` is undefined
 * while the career rankings load; the other three records do not wait for it.
 *
 * @param doubted titles that a newer read of the results denies
 */
export const buildRecordBook = (
  source: RecordBookSource,
  careers?: readonly RecordCareerWins[],
  doubted?: Parameters<typeof verifiedStats>[1]
): RecordBook => {
  const teams: TeamLookup = new Map(source.teams.map((team) => [team.id, team]));
  const seasons = sortSeasons(source.seasons);
  const seasonById = new Map(seasons.map((season) => [season.id, season]));
  const seasonOrder = new Map(seasons.map((season, index) => [season.id, index]));

  const runs = computeSeasonRuns(source).filter((run) => seasonById.has(run.seasonId));

  // The league record: the longest run in any one season, every holder.
  let bestRun = 0;
  for (const run of runs) bestRun = Math.max(bestRun, run.length);
  const streak: LeagueRecord<StreakHolder> | null =
    bestRun === 0
      ? null
      : {
          value: bestRun,
          holders: runs
            .filter((run) => run.length === bestRun)
            .sort(
              (a, b) =>
                (seasonOrder.get(a.seasonId) ?? 0) - (seasonOrder.get(b.seasonId) ?? 0) ||
                a.teamId.localeCompare(b.teamId)
            )
            .map((run) => ({
              ...makeTeamRef(teams, run.teamId),
              seasonId: run.seasonId,
              seasonName: seasonById.get(run.seasonId)?.name ?? 'Unknown season',
              part: run.part,
              games: listSeasonGames(run, teams),
            })),
        };

  const seasonsWithResults = new Set(runs.map((run) => run.seasonId));
  const firstWithResults = seasons.find((season) => seasonsWithResults.has(season.id));

  return {
    ...verifiedTitles(source, seasons, teams, doubted),
    ...verifiedCareerWins(careers ?? [], teams),
    streak,
    ...verifiedPowerScore(source, seasons, teams, doubted),
    coverage: {
      seasonCount: seasons.length,
      firstSeasonName: seasons[0]?.name ?? null,
      latestSeasonName: seasons[seasons.length - 1]?.name ?? null,
      streakFirstSeasonName: firstWithResults?.name ?? null,
      completedSeasonCount: seasons.filter(isCompletedSeason).length,
    },
  };
};
