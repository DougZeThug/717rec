/**
 * The offseason edition of the Insights page: six short stories from the
 * league's finished seasons. Pure functions over the same source as the League
 * Record Book. Every rule here is written down in
 * docs/product-description/stats/insights.md.
 */
import { formatOrdinal } from '@/utils/percentileUtils';
import { capital, inWords } from '@/utils/seasonCard/words';

import {
  championsHeadline,
  competitiveChampion,
  divisionLabel,
  isCompetitive,
  isFinishedSeason,
  pickChampions,
  type SeasonChampion,
  type SeasonTeamRow,
  type TitleUnderReview,
  titleUnderReview,
} from './champions';
import { isDecided } from './isDecided';
import {
  buildRecordBook,
  makeTeamRef,
  type RecordBookSource,
  type RecordSeason,
  type RecordSeasonStat,
  sortSeasons,
  type TeamLookup,
  type TeamRef,
} from './recordBook';
import { verifiedStats } from './verifiedTitles';
import { type CheckedTotals, checkTotals, scoreRange } from './verifiedTotals';

/** One finished season with its team rows. */
interface Season extends Pick<RecordSeason, 'id' | 'name'> {
  /** The champion flag only where the results hold it. */
  rows: RecordSeasonStat[];
  /** The rows whose title the results deny. */
  doubted: RecordSeasonStat[];
}

/** What every story reads. `seasons` is oldest first and never empty. */
interface Shelf {
  source: RecordBookSource;
  teams: TeamLookup;
  seasons: Season[];
  last: Season;
  previous: Season | undefined;
  /** Titles that a newer read denies: `source` is older than their season's results. */
  alsoDoubted: DoubtedTitles;
  /** What the results make of one stored row. */
  totalsOf: (row: RecordSeasonStat) => CheckedTotals;
}

/** Titles that some results deny: a team and a season. */
type DoubtedTitles = readonly Pick<RecordSeasonStat, 'teamId' | 'seasonId'>[];

interface ChampionsStory {
  seasonId: string;
  headline: string;
  /** `record` is null while the results prove the stored one wrong and do not give another. */
  champions: (SeasonChampion<SeasonTeamRow & TeamRef & { record: string | null }> & {
    note: string;
  })[];
  /** One line for each title the results deny. */
  underReview: TitleUnderReview[];
}

interface TitleRaceStory {
  headline: string;
  summary: string;
  /** Who won the titles the leader did not. */
  breakers: string | null;
  /** `team` is null for a season whose Competitive result is under review. */
  titles: { seasonId: string; seasonName: string; team: TeamRef | null; broke: boolean }[];
}

export interface Rivalry {
  first: TeamRef;
  second: TeamRef;
  firstWins: number;
  secondWins: number;
  /** Matches without a winner whose stored games are level. They decide nothing. */
  ties: number;
}

interface NumberToBeat {
  value: string;
  label: string;
  scope: string;
  /** Each joint holder once, with every season it did it in. */
  holders: { team: TeamRef; seasonNames: string }[];
}

interface PowerScoreGain {
  team: TeamRef;
  before: string;
  after: string;
  gain: number;
  record: string;
}

interface ThirdGamesStory {
  headline: string;
  text: string;
  /** Newest first. */
  seasons: { seasonId: string; seasonName: string; third: number; matches: number }[];
}

export interface OffseasonStories {
  seasonName: string;
  coverage: string;
  /** Every title that the results deny, in any finished season. */
  doubted: DoubtedTitles;
  champions: ChampionsStory | null;
  titleRace: TitleRaceStory | null;
  rivalries: { headline: string; pairs: Rivalry[] } | null;
  numbers: NumberToBeat[];
  /** The records that name nobody: a corrected season could hold them. */
  numbersInReview: string[];
  gains: PowerScoreGain[];
  thirdGames: ThirdGamesStory | null;
}

const SHOWN_TITLES = 10;
const SHOWN = 3;
const MIN_DECISIONS = 10;
const MIN_MATCHES = 8;

const matchesOf = (row: RecordSeasonStat): number => row.matchWins + row.matchLosses;
const byName = (a: TeamRef, b: TeamRef): number => a.teamName.localeCompare(b.teamName);

const readShelf = (
  source: RecordBookSource,
  todayKey: string,
  alsoDoubted: DoubtedTitles
): Shelf | null => {
  const { stats, doubted } = verifiedStats(source, alsoDoubted);
  const seasons = sortSeasons(source.seasons)
    .filter((season) => isFinishedSeason(season, todayKey))
    .map(({ id, name }) => ({
      id,
      name,
      rows: stats.filter((row) => row.seasonId === id),
      doubted: doubted.filter((row) => row.seasonId === id),
    }))
    .filter((season) => season.rows.length > 0);
  const last = seasons.at(-1);
  if (!last) return null;
  const teams = new Map(source.teams.map((team) => [team.id, team]));
  return {
    source,
    teams,
    seasons,
    last,
    previous: seasons.at(-2),
    alsoDoubted,
    totalsOf: checkTotals(source, alsoDoubted),
  };
};

const printRecord = ({ record }: CheckedTotals): string | null =>
  record && `${record.wins}–${record.losses}`;

const tellChampions = ({
  seasons,
  teams,
  last,
  previous,
  totalsOf,
}: Shelf): ChampionsStory | null => {
  const rows = last.rows.map((row) => ({
    ...makeTeamRef(teams, row.teamId),
    divisionName: row.divisionName,
    champion: row.champion,
    record: printRecord(totalsOf(row)),
  }));
  const picked = pickChampions(rows, previous?.rows ?? []);
  const underReview = last.doubted.map((row) => titleUnderReview(row.teamId, row.divisionName));
  if (picked.length + underReview.length === 0) return null;
  const champions = picked.map((champion) => {
    const titles = seasons.filter((season) =>
      season.rows.some((row) => row.champion && row.teamId === champion.teamId)
    ).length;
    const nth = titles === 1 ? 'First' : formatOrdinal(titles);
    const note = champion.kept ? `Kept the title · ${nth} on record` : `${nth} title on record`;
    return { ...champion, note };
  });
  // Home leads with the top champion. Here every division gets the same room.
  const headline =
    champions.length > 1
      ? `${capital(inWords(champions.length))} ways to win it.`
      : championsHeadline(last.name, picked);
  return { seasonId: last.id, headline, champions, underReview };
};

/** The one team with the most titles, or null when two share the lead. */
const soleLeader = (counts: ReadonlyMap<string, number>): string | null => {
  const best = Math.max(...counts.values());
  const leaders = [...counts].filter(([, count]) => count === best);
  return leaders.length === 1 ? leaders[0][0] : null;
};

const joinNames = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** "Offdogs (Fall 2025) and Sha-Bags (Spring 2026) broke the run." Null when nobody did. */
const breakersLine = (titles: TitleRaceStory['titles']): string | null => {
  const wonBy = new Map<string, string[]>();
  for (const { team, seasonName, broke } of titles) {
    if (team && broke) wonBy.set(team.teamName, [...(wonBy.get(team.teamName) ?? []), seasonName]);
  }
  if (wonBy.size === 0) return null;
  const names = [...wonBy].map(([name, seasonNames]) => `${name} (${seasonNames.join(', ')})`);
  return `${joinNames(names)} broke the run.`;
};

/** " One result is under review.", so a gap in the strip is never a surprise. */
const gapNote = (gaps: number): string => {
  if (gaps === 0) return '';
  return gaps === 1
    ? ' One result is under review.'
    : ` ${capital(inWords(gaps))} results are under review.`;
};

/**
 * The Competitive champions, season by season. A season whose title the results
 * deny keeps its place in the strip with nobody in it: it counts for no team and
 * in no total.
 */
const tellTitleRace = ({ seasons, teams, last }: Shelf): TitleRaceStory | null => {
  const all = seasons.flatMap((season): { season: Season; team: TeamRef | null }[] => {
    const winner = competitiveChampion(season.rows);
    if (winner) return [{ season, team: makeTeamRef(teams, winner.teamId) }];
    const isGap =
      season.doubted.some((row) => isCompetitive(row.divisionName)) &&
      !season.rows.some((row) => row.champion && isCompetitive(row.divisionName));
    return isGap ? [{ season, team: null }] : [];
  });
  const shown = all.slice(-SHOWN_TITLES);
  const won = shown.flatMap(({ season, team }) => (team ? [{ season, team }] : []));
  // One title is not a race: the champions story already tells it.
  if (shown.length < 2 || won.length === 0) return null;
  const counts = new Map<string, number>();
  for (const { team } of won) counts.set(team.teamId, (counts.get(team.teamId) ?? 0) + 1);

  const newest = won[won.length - 1];
  const wins = counts.get(newest.team.teamId) ?? 0;
  const isRunaway =
    won.length > 1 &&
    newest.season.id === last.id &&
    wins * 2 >= won.length &&
    soleLeader(counts) === newest.team.teamId;
  const titles = shown.map(({ season, team }) => ({
    seasonId: season.id,
    seasonName: season.name,
    team,
    broke: isRunaway && team !== null && team.teamId !== newest.team.teamId,
  }));
  const gaps = gapNote(shown.length - won.length);
  if (!isRunaway) {
    const summary = gaps
      ? `The last ${shown.length} Competitive seasons.${gaps}`
      : `The last ${shown.length} Competitive titles, season by season.`;
    return { headline: 'The race for the top title', summary, breakers: null, titles };
  }
  const total = `${all.length > shown.length ? 'the last ' : ''}${won.length}`;
  return {
    headline: `Who can stop ${newest.team.teamName}?`,
    summary: `${wins} of ${total} Competitive titles.${gaps}`,
    breakers: breakersLine(titles),
    titles,
  };
};

/** Every match of the league, regular season and playoffs, with its season. */
const allMeetings = ({ regularMatches, playoffMatches, brackets }: RecordBookSource) => {
  const bracketSeason = new Map(brackets.map((bracket) => [bracket.id, bracket.seasonId]));
  return [
    ...regularMatches,
    ...playoffMatches.map((match) => ({
      ...match,
      isLevel: false,
      seasonId: bracketSeason.get(match.bracketId ?? '') ?? null,
    })),
  ];
};

interface Meetings {
  ids: [string, string];
  wins: [number, number];
  ties: number;
  /** The place of the newest season they met in; -1 when no season is known. */
  newest: number;
}

const countMeetings = ({ source, last }: Shelf): Meetings[] => {
  const playing = new Set(
    last.rows.filter((row) => divisionLabel(row.divisionName)).map((row) => row.teamId)
  );
  const place = new Map(sortSeasons(source.seasons).map((season, index) => [season.id, index]));
  const pairs = new Map<string, Meetings>();
  for (const match of allMeetings(source)) {
    const { team1Id, team2Id, winnerId, seasonId, isLevel } = match;
    if (!team1Id || !team2Id || !playing.has(team1Id) || !playing.has(team2Id)) continue;
    const isTie = winnerId === null && isLevel === true;
    // No winner and no level games: a score that is missing, not a tie.
    if (!isTie && !isDecided(match)) continue;
    const ids: [string, string] = team1Id < team2Id ? [team1Id, team2Id] : [team2Id, team1Id];
    const key = ids.join('|');
    const pair = pairs.get(key) ?? { ids, wins: [0, 0], ties: 0, newest: -1 };
    if (isTie) pair.ties += 1;
    else pair.wins[winnerId === ids[0] ? 0 : 1] += 1;
    pair.newest = Math.max(pair.newest, place.get(seasonId ?? '') ?? -1);
    pairs.set(key, pair);
  }
  return [...pairs.values()];
};

const RIVALRY_HEADLINES = ['Dead even', 'Too close to call'];

const tellRivalries = (shelf: Shelf): OffseasonStories['rivalries'] => {
  const pairs = countMeetings(shelf)
    .filter(({ wins }) => wins[0] + wins[1] >= MIN_DECISIONS)
    .map(({ ids, wins, ties, newest }) => {
      // The team ahead first; level teams by name.
      const [ahead, behind] = ids
        .map((id, index) => ({ team: makeTeamRef(shelf.teams, id), wins: wins[index] }))
        .sort((a, b) => b.wins - a.wins || byName(a.team, b.team));
      return {
        newest,
        first: ahead.team,
        second: behind.team,
        firstWins: ahead.wins,
        secondWins: behind.wins,
        ties,
      };
    })
    .sort(
      (a, b) =>
        a.firstWins - a.secondWins - (b.firstWins - b.secondWins) ||
        b.firstWins + b.secondWins - (a.firstWins + a.secondWins) ||
        b.newest - a.newest ||
        byName(a.first, b.first) ||
        byName(a.second, b.second)
    )
    .slice(0, SHOWN);
  if (pairs.length === 0) return null;
  const gap = pairs[0].firstWins - pairs[0].secondWins;
  return { headline: RIVALRY_HEADLINES[gap] ?? 'The closest rivalries', pairs };
};

type SeasonHolder = TeamRef & { seasonName: string };

/** One entry per team: "Winter 1 2026, Summer 1 2026". */
const groupHolders = (holders: readonly SeasonHolder[]): NumberToBeat['holders'] => {
  const byTeam = new Map<string, NumberToBeat['holders'][number]>();
  for (const holder of holders) {
    const { seasonNames } = byTeam.get(holder.teamId) ?? {};
    byTeam.set(holder.teamId, {
      team: holder,
      seasonNames: seasonNames ? `${seasonNames}, ${holder.seasonName}` : holder.seasonName,
    });
  }
  return [...byTeam.values()];
};

const tellNumbers = ({
  source,
  teams,
  seasons,
  alsoDoubted,
  totalsOf,
}: Shelf): Pick<OffseasonStories, 'numbers' | 'numbersInReview'> => {
  const { streak, powerScore, isPowerScoreInReview } = buildRecordBook(
    source,
    undefined,
    alsoDoubted
  );
  const rows = seasons.flatMap((season) =>
    season.rows.map((row) => ({ season, teamId: row.teamId, totals: totalsOf(row) }))
  );
  const mostWins = Math.max(...rows.map(({ totals }) => totals.record?.wins ?? 0));
  const isWinsInReview = rows.some(
    ({ totals }) => !totals.record && totals.mostWins > 0 && totals.mostWins >= mostWins
  );
  // The run is counted from the results, so it is as good as they are. A team whose
  // wins are open can hold it too, if it can have won that many.
  const isStreakInReview =
    streak && rows.some(({ totals }) => !totals.record && totals.mostWins >= streak.value);

  const numbers: NumberToBeat[] = [];
  const numbersInReview: string[] = [];
  const add = (value: string, label: string, scope: string, holders: SeasonHolder[]) =>
    numbers.push({ value, label, scope, holders: groupHolders(holders) });

  if (isStreakInReview) numbersInReview.push('Straight wins');
  else if (streak) add(`${streak.value}`, 'Straight wins', 'In one season', streak.holders);
  if (isPowerScoreInReview) numbersInReview.push('Power Score');
  else if (powerScore) {
    const score = (powerScore.value * 100).toFixed(1);
    add(score, 'Power Score', 'In one season, under current weights', powerScore.holders);
  }
  if (isWinsInReview) numbersInReview.push('Match wins');
  else if (mostWins > 0) {
    const holders = rows
      .filter(({ totals }) => totals.record?.wins === mostWins)
      .map(({ season, teamId }) => ({ ...makeTeamRef(teams, teamId), seasonName: season.name }));
    add(`${mostWins}`, 'Match wins', 'In one season, playoffs included', holders);
  }
  return { numbers, numbersInReview };
};

const printedScore = (score: number): number => Number((score * 100).toFixed(1));
const shownScore = (row: RecordSeasonStat): number | null =>
  row.powerScore === null || matchesOf(row) < MIN_MATCHES ? null : printedScore(row.powerScore);
/** The difference of the two printed numbers, so the sum on the page is right. */
const printedGain = (after: number, before: number): number => Number((after - before).toFixed(1));

/**
 * The division as stored, not its label: the label prints "Recreational High" as
 * "Recreational", and a move up a division raises the score by itself.
 */
const storedDivision = (row: RecordSeasonStat) => row.divisionName?.trim().toLowerCase();

/** Empty too when a corrected season could be one of the biggest: nobody moves up in its place. */
const tellGains = ({ teams, last, previous, totalsOf }: Shelf): PowerScoreGain[] => {
  const pairs = last.rows.flatMap((row) => {
    const old = previous?.rows.find((candidate) => candidate.teamId === row.teamId);
    // No label: Hidden, or no division at all.
    if (!old || !divisionLabel(row.divisionName)) return [];
    if (storedDivision(old) !== storedDivision(row)) return [];
    const after = shownScore(row);
    const before = shownScore(old);
    if (after === null || before === null) return [];
    const [now, then] = [totalsOf(row), totalsOf(old)];
    return [
      {
        isStale: now.isStale || then.isStale,
        mostGain: printedGain(
          printedScore(scoreRange(row, now).high),
          printedScore(scoreRange(old, then).low)
        ),
        team: makeTeamRef(teams, row.teamId),
        before: before.toFixed(1),
        after: after.toFixed(1),
        gain: printedGain(after, before),
        record: `${row.matchWins}–${row.matchLosses}`,
      },
    ];
  });
  const shown = pairs
    .filter(({ gain, isStale }) => gain > 0 && !isStale)
    .sort((a, b) => b.gain - a.gain || byName(a.team, b.team))
    .slice(0, SHOWN);
  const toBeat = shown.length < SHOWN ? 0 : shown[SHOWN - 1].gain;
  return pairs.some(({ isStale, mostGain }) => isStale && mostGain > 0 && mostGain >= toBeat)
    ? []
    : shown;
};

/** ", the highest share since Spring 2025". Empty when there is no such claim to make. */
const shareClaim = (seasons: ThirdGamesStory['seasons'], isLast: boolean): string => {
  const [newest, ...earlier] = seasons;
  if (!isLast || earlier.length === 0) return '';
  const share = newest.third / newest.matches;
  const index = earlier.findIndex(({ third, matches }) => third / matches >= share);
  if (index === 0) return '';
  return `, the highest share ${index < 0 ? 'on record' : `since ${earlier[index].seasonName}`}`;
};

/**
 * A match is best of three. The winner takes two games, so every game win over
 * two per match is a loser's one: a match that went to a third game. A tie has
 * no winner, so a season with one cannot be counted this way and is left out.
 * So is a season with fewer than none or more than one third game per match:
 * its stored games cannot be right. A season with a corrected result has old games,
 * and with that season out, no share is called the highest.
 */
const tellThirdGames = ({ source, seasons, last, totalsOf }: Shelf): ThirdGamesStory | null => {
  const tied = new Set(
    source.regularMatches.filter((match) => !match.winnerId).map((match) => match.seasonId)
  );
  const settled = seasons.filter(({ rows }) => !rows.some((row) => totalsOf(row).isStale));
  const shown = settled
    .map(({ id, name, rows }) => {
      const matches = rows.reduce((sum, row) => sum + row.matchWins, 0);
      const games = rows.reduce((sum, row) => sum + row.gameWins, 0);
      return { seasonId: id, seasonName: name, matches, third: games - 2 * matches };
    })
    .filter(
      ({ seasonId, matches, third }) =>
        matches > 0 && third >= 0 && third <= matches && !tied.has(seasonId)
    )
    .reverse();
  if (shown.length === 0) return null;
  const [newest] = shown;
  const claim =
    settled.length === seasons.length ? shareClaim(shown, newest.seasonId === last.id) : '';
  return {
    headline: `${Math.round((newest.third / newest.matches) * 100)}% went the distance`,
    text: `In ${newest.seasonName}, ${newest.third} of ${newest.matches} matches went to a third game${claim}.`,
    seasons: shown,
  };
};

const coverageLine = (seasons: readonly Season[]): string =>
  seasons.length === 1
    ? `From 1 completed season: ${seasons[0].name}.`
    : `From ${seasons.length} completed seasons: ${seasons[0].name} to ${seasons[seasons.length - 1].name}.`;

/**
 * Every story the finished seasons can tell. Null when no season is finished.
 *
 * @param alsoDoubted titles that the page's newer read of the results denies
 */
export const buildOffseasonStories = (
  source: RecordBookSource,
  todayKey: string,
  alsoDoubted: DoubtedTitles = []
): OffseasonStories | null => {
  const shelf = readShelf(source, todayKey, alsoDoubted);
  if (!shelf) return null;
  return {
    seasonName: shelf.last.name,
    coverage: coverageLine(shelf.seasons),
    doubted: shelf.seasons.flatMap((season) => season.doubted),
    champions: tellChampions(shelf),
    titleRace: tellTitleRace(shelf),
    rivalries: tellRivalries(shelf),
    ...tellNumbers(shelf),
    gains: tellGains(shelf),
    thirdGames: tellThirdGames(shelf),
  };
};
