/**
 * The lead story of the Insights page while a season runs: two teams whose
 * regular-season record says one thing and whose playoff record says the other.
 * Pure function over the Record Book read, so its counts match the match log on
 * Compare. Nothing here is written down: a corrected score changes the story.
 */
import type { LastMeeting } from '@/types/headToHead';
import { leagueNightKey } from '@/utils/leagueNight';

import { isDecided } from './isDecided';
import {
  makeTeamRef,
  type RecordBookSource,
  type RecordSeason,
  sortSeasons,
  type TeamRef,
} from './recordBook';

/** One side's wins in each part of the series. */
interface SplitSide {
  team: TeamRef;
  regular: number;
  playoffs: number;
}

/** The newest finished part of the running season. */
export type LatestPlay =
  | {
      kind: 'week';
      seasonId: string;
      week: number;
      weekStart: Date;
      weekEnd: Date;
      /** The league day it is now: a night of this week that is not over does not count. */
      today: string;
    }
  /** A playoff match has no stored day, so the whole bracket is the newest part. */
  | { kind: 'playoffs'; seasonId: string };

/** When the pair met last. Null `lastMet`: no day and no season is stored. */
type Meeting =
  | { kind: 'week'; week: number }
  | { kind: 'playoffs' }
  /** Before the newest part: an older story, and the page says so. */
  | { kind: 'archive'; lastMet: LastMeeting | null };

export interface StakesSplit {
  /** Leads the regular season. */
  regularLeader: SplitSide;
  /** Leads the playoffs. */
  playoffLeader: SplitSide;
  /** Decided matches: the ones the headline counts. */
  matches: number;
  /** Every match of the series, ties too: what the match list on Compare shows. */
  meetings: number;
  /** The meetings with no winner, in each part. */
  ties: { regular: number; playoffs: number };
  headline: string;
  meeting: Meeting;
}

/** The same floor as the rivalries of the offseason edition. */
const MIN_MATCHES = 10;
/** Under three matches in a part, one night decides who leads it. */
const MIN_PART_MATCHES = 3;

interface Series {
  ids: [string, string];
  regular: [number, number];
  playoffs: [number, number];
  ties: { regular: number; playoffs: number };
  /** The place of the newest season they met in; -1 when no season is known. */
  newestSeason: number;
  /** The newest regular-season date, as stored. A playoff match has none. */
  newestDate: string;
  /** The place of the season that date is in, and of the newest playoff match. */
  dateSeason: number;
  playoffSeason: number;
  /** A playoff match with no season: which meeting was last is not known. */
  isUndated: boolean;
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

const readSeries = (
  source: RecordBookSource,
  playing: ReadonlySet<string>,
  place: ReadonlyMap<string, number>
): Series[] => {
  const bracketSeason = new Map(source.brackets.map(({ id, seasonId }) => [id, seasonId]));
  const all = new Map<string, Series>();

  const count = (
    match: { team1Id: string | null; team2Id: string | null; winnerId: string | null },
    part: 'regular' | 'playoffs',
    seasonId: string | null | undefined,
    date: string
  ) => {
    const { team1Id, team2Id } = match;
    if (!team1Id || !team2Id || !playing.has(team1Id) || !playing.has(team2Id)) return;
    const ids: [string, string] = team1Id < team2Id ? [team1Id, team2Id] : [team2Id, team1Id];
    const key = pairKey(team1Id, team2Id);
    const series = all.get(key) ?? {
      ids,
      regular: [0, 0],
      playoffs: [0, 0],
      ties: { regular: 0, playoffs: 0 },
      newestSeason: -1,
      newestDate: '',
      dateSeason: -1,
      playoffSeason: -1,
      isUndated: false,
    };
    const season = place.get(seasonId ?? '') ?? -1;
    // A tie is a meeting, and no win for either side.
    if (isDecided(match)) series[part][match.winnerId === ids[0] ? 0 : 1] += 1;
    else series.ties[part] += 1;
    series.newestSeason = Math.max(series.newestSeason, season);
    if (part === 'playoffs') {
      series.playoffSeason = Math.max(series.playoffSeason, season);
      series.isUndated ||= season < 0;
    }
    if (date > series.newestDate) {
      series.newestDate = date;
      series.dateSeason = season;
    }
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

/** The pairs that met in the newest finished part of the season. A tie is a meeting too. */
const readLatestPairs = (source: RecordBookSource, latest: LatestPlay | null): Set<string> => {
  if (!latest) return new Set();
  const { seasonId } = latest;
  const inSeason = new Set(
    source.brackets.filter((bracket) => bracket.seasonId === seasonId).map(({ id }) => id)
  );
  const met =
    latest.kind === 'playoffs'
      ? source.playoffMatches.filter(
          (match) => isDecided(match) && inSeason.has(match.bracketId ?? '')
        )
      : source.regularMatches.filter((match) => {
          const time = Date.parse(match.date ?? '');
          return (
            match.seasonId === seasonId &&
            time >= latest.weekStart.getTime() &&
            time < latest.weekEnd.getTime() &&
            (leagueNightKey(match.date) ?? '') < latest.today
          );
        });
  return new Set(
    met.flatMap(({ team1Id, team2Id }) => (team1Id && team2Id ? [pairKey(team1Id, team2Id)] : []))
  );
};

/** The same answer as "Last met" on Compare (src/services/lastMeetings.ts). */
const lastMetOf = (series: Series, seasons: RecordSeason[]): LastMeeting | null => {
  const { newestDate, dateSeason, playoffSeason, isUndated } = series;
  if (isUndated) return null;
  const season = seasons.at(playoffSeason);
  // The playoffs close a season, so they come after its regular matches.
  const isLater =
    dateSeason >= 0 ? playoffSeason >= dateSeason : newestDate < (season?.startDate ?? '');
  if (playoffSeason >= 0 && season && isLater) return { playoffSeason: season.name };
  return newestDate ? { date: newestDate } : null;
};

/** A tie is a match of that part too: "won all 3" would hide it. */
const teamWon = (
  { team }: SplitSide,
  wins: number,
  decided: number,
  ties: number,
  part: string
): string => {
  const plain = wins === decided ? `all ${decided}` : `${wins} of the ${decided}`;
  const won = ties > 0 ? `${wins} and tied ${ties} of the ${decided + ties}` : plain;
  return `${team.teamName} won ${won} ${part} matches.`;
};

/** Past tense on purpose: "won" is right for a team name in one word or in five. */
const headlineOf = ({
  regularLeader: first,
  playoffLeader: second,
  matches,
  ties,
}: Pick<StakesSplit, 'regularLeader' | 'playoffLeader' | 'matches' | 'ties'>) => {
  const firstWins = first.regular + first.playoffs;
  const all = ties.regular + ties.playoffs > 0 ? `${matches} decided matches` : `${matches}`;
  const inPlayoffs = teamWon(
    second,
    second.playoffs,
    first.playoffs + second.playoffs,
    ties.playoffs,
    'playoff'
  );
  if (firstWins * 2 === matches) return `${firstWins} wins each. ${inPlayoffs}`;
  if (firstWins * 2 > matches) {
    return `${first.team.teamName} won ${firstWins} of ${all}. ${inPlayoffs}`;
  }
  const inRegular = teamWon(
    first,
    first.regular,
    first.regular + second.regular,
    ties.regular,
    'regular-season'
  );
  return `${second.team.teamName} won ${matches - firstWins} of ${all}. ${inRegular}`;
};

/** Lower-case words with one space around each, so "Air" is not found in "Fair". */
const words = (text: string): string => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `;

/**
 * The split to lead with, or null when no pair has a real one: the page then
 * starts with its charts, never with a story made to fit.
 *
 * `playing` is the teams on this season's board. A pair that met in the newest
 * finished week goes first: Insights explains the week, and an older series of a
 * team in the news does not. Then a pair the league's own published headline
 * names, the pair that met last, the closest series, the longest and the names.
 */
export const pickStakesSplit = (
  source: RecordBookSource,
  playing: ReadonlySet<string>,
  publishedHeadline: string | null = null,
  latest: LatestPlay | null = null
): StakesSplit | null => {
  const teams = new Map(source.teams.map((team) => [team.id, team]));
  const published = words(publishedHeadline ?? '');
  const seasons = sortSeasons(source.seasons);
  const place = new Map(seasons.map((season, index) => [season.id, index]));
  const latestPairs = readLatestPairs(source, latest);

  const meetingOf = (series: Series, isLatest: boolean): Meeting => {
    if (latest && isLatest) {
      return latest.kind === 'week' ? { kind: 'week', week: latest.week } : { kind: 'playoffs' };
    }
    return { kind: 'archive', lastMet: lastMetOf(series, seasons) };
  };

  const splits = readSeries(source, playing, place).flatMap((series) => {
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
    const { ties } = series;
    const meetings = matches + ties.regular + ties.playoffs;
    const split = { regularLeader, playoffLeader, matches, meetings, ties };
    const isLatest = latestPairs.has(pairKey(...series.ids));
    return [
      {
        ...series,
        split: { ...split, headline: headlineOf(split), meeting: meetingOf(series, isLatest) },
        isLatest,
        gap: Math.abs(a.regular + a.playoffs - b.regular - b.playoffs),
        named: [a, b].some(({ team }) => published.includes(words(team.teamName))) ? 1 : 0,
      },
    ];
  });

  splits.sort(
    (a, b) =>
      Number(b.isLatest) - Number(a.isLatest) ||
      b.named - a.named ||
      b.newestSeason - a.newestSeason ||
      b.newestDate.localeCompare(a.newestDate) ||
      a.gap - b.gap ||
      b.split.matches - a.split.matches ||
      a.split.headline.localeCompare(b.split.headline)
  );
  return splits[0]?.split ?? null;
};
