/**
 * The lead story of the Insights page while a season runs: two teams whose
 * regular-season record says one thing and whose playoff record says the other.
 * Pure function over the Record Book read, so its counts match the match log on
 * Compare. Nothing here is written down: a corrected score changes the story.
 */
import {
  isDecided,
  makeTeamRef,
  type RecordBookSource,
  sortSeasons,
  type TeamRef,
} from './recordBook';

/** One side's wins in each part of the series. */
interface SplitSide {
  team: TeamRef;
  regular: number;
  playoffs: number;
}

export interface StakesSplit {
  /** Leads the regular season. */
  regularLeader: SplitSide;
  /** Leads the playoffs. */
  playoffLeader: SplitSide;
  matches: number;
  headline: string;
}

/** The same floor as the rivalries of the offseason edition. */
const MIN_MATCHES = 10;
/** Under three matches in a part, one night decides who leads it. */
const MIN_PART_MATCHES = 3;

interface Series {
  ids: [string, string];
  regular: [number, number];
  playoffs: [number, number];
  /** The place of the newest season they met in; -1 when no season is known. */
  newestSeason: number;
  /** The newest regular-season date, as stored. A playoff match has none. */
  newestDate: string;
}

const readSeries = (source: RecordBookSource, playing: ReadonlySet<string>): Series[] => {
  const place = new Map(sortSeasons(source.seasons).map((season, index) => [season.id, index]));
  const bracketSeason = new Map(source.brackets.map(({ id, seasonId }) => [id, seasonId]));
  const all = new Map<string, Series>();

  const count = (
    match: { team1Id: string | null; team2Id: string | null; winnerId: string | null },
    part: 'regular' | 'playoffs',
    seasonId: string | null | undefined,
    date: string
  ) => {
    if (!isDecided(match)) return;
    const { team1Id, team2Id, winnerId } = match;
    if (!playing.has(team1Id) || !playing.has(team2Id)) return;
    const ids: [string, string] = team1Id < team2Id ? [team1Id, team2Id] : [team2Id, team1Id];
    const key = ids.join('|');
    const series = all.get(key) ?? {
      ids,
      regular: [0, 0],
      playoffs: [0, 0],
      newestSeason: -1,
      newestDate: '',
    };
    series[part][winnerId === ids[0] ? 0 : 1] += 1;
    series.newestSeason = Math.max(series.newestSeason, place.get(seasonId ?? '') ?? -1);
    if (date > series.newestDate) series.newestDate = date;
    all.set(key, series);
  };

  for (const match of source.regularMatches) {
    count(match, 'regular', match.seasonId, match.date ?? '');
  }
  for (const match of source.playoffMatches) {
    count(match, 'playoffs', bracketSeason.get(match.bracketId ?? ''), '');
  }
  return [...all.values()];
};

const teamWon = ({ team }: SplitSide, wins: number, of: number, part: string): string =>
  `${team.teamName} won ${wins === of ? `all ${of}` : `${wins} of the ${of}`} ${part} matches.`;

/** Past tense on purpose: "won" is right for a team name in one word or in five. */
const headlineOf = ({ regularLeader, playoffLeader, matches }: Omit<StakesSplit, 'headline'>) => {
  const [first, second] = [regularLeader, playoffLeader];
  const firstWins = first.regular + first.playoffs;
  const inPlayoffs = teamWon(second, second.playoffs, first.playoffs + second.playoffs, 'playoff');
  if (firstWins * 2 === matches) return `${firstWins} wins each. ${inPlayoffs}`;
  if (firstWins * 2 > matches) {
    return `${first.team.teamName} won ${firstWins} of ${matches}. ${inPlayoffs}`;
  }
  const inRegular = teamWon(first, first.regular, first.regular + second.regular, 'regular-season');
  return `${second.team.teamName} won ${matches - firstWins} of ${matches}. ${inRegular}`;
};

/** Lower-case words with one space around each, so "Air" is not found in "Fair". */
const words = (text: string): string => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;

/**
 * The split to lead with, or null when no pair has a real one: the page then
 * starts with its charts, never with a story made to fit.
 *
 * `playing` is the teams on this season's board. A pair the league's own
 * published headline names goes first; then the pair that met last, the closest
 * series, the longest one and the names.
 */
export const pickStakesSplit = (
  source: RecordBookSource,
  playing: ReadonlySet<string>,
  publishedHeadline: string | null = null
): StakesSplit | null => {
  const teams = new Map(source.teams.map((team) => [team.id, team]));
  const published = words(publishedHeadline ?? '');

  const splits = readSeries(source, playing).flatMap((series) => {
    const [a, b] = series.ids.map((id, index): SplitSide => ({
      team: makeTeamRef(teams, id),
      regular: series.regular[index],
      playoffs: series.playoffs[index],
    }));
    const matches = a.regular + b.regular + a.playoffs + b.playoffs;
    const flips = (a.regular - b.regular) * (a.playoffs - b.playoffs) < 0;
    const shorterPart = Math.min(a.regular + b.regular, a.playoffs + b.playoffs);
    if (!flips || matches < MIN_MATCHES || shorterPart < MIN_PART_MATCHES) return [];
    const [regularLeader, playoffLeader] = a.regular > b.regular ? [a, b] : [b, a];
    const split = { regularLeader, playoffLeader, matches };
    return [
      {
        ...series,
        split: { ...split, headline: headlineOf(split) },
        gap: Math.abs(a.regular + a.playoffs - b.regular - b.playoffs),
        named: [a, b].some(({ team }) => published.includes(words(team.teamName))) ? 1 : 0,
      },
    ];
  });

  splits.sort(
    (a, b) =>
      b.named - a.named ||
      b.newestSeason - a.newestSeason ||
      b.newestDate.localeCompare(a.newestDate) ||
      a.gap - b.gap ||
      b.split.matches - a.split.matches ||
      a.split.headline.localeCompare(b.split.headline)
  );
  return splits[0]?.split ?? null;
};
