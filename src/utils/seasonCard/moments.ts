import { format } from 'date-fns';

import type { CardSeason, SeasonCardSource } from '@/types/seasonCard';
import { categorizeDivision } from '@/utils/career/calculateDivisionRecords';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { leagueDayDate, leagueNightKey } from '@/utils/leagueNight';
import { formatOrdinal } from '@/utils/percentileUtils';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';

/** Fewer losses than this before a first win is an ordinary start. */
const MIN_LOSSES_BEFORE_WIN = 3;
/** Fewer matches than this that went to Game 3 is one night's luck. */
const MIN_GAME_THREES = 3;

interface MomentInput {
  source: SeasonCardSource;
  season: CardSeason;
  teamName: string;
  /** The season in order; empty when the rows do not add up. */
  matches: readonly NamedMatch[];
  compareLink: (opponentId: string) => SeasonCardOption['link'];
}

type Shown = NamedMatch & { opponentId: string; opponentName: string; games: [number, number] };

/** A match a sentence can be written about: a known opponent and a known score. */
const canTell = (match: NamedMatch): match is Shown =>
  match.opponentId !== null && match.opponentName !== null && match.games !== null;

const NUMBERS = 'no one two three four five six seven eight nine ten'.split(' ');
const inWords = (count: number): string => NUMBERS[count] ?? String(count);
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const list = (parts: string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;

const score = ({ games }: Shown): string => `${games[0]}–${games[1]}`;
const wentThree = (match: NamedMatch): boolean =>
  match.games !== null && Math.min(...match.games) === 1 && Math.max(...match.games) === 2;
const isSweep = ({ games }: Shown): boolean => games[1] === 0;

const nightOf = (match: NamedMatch): string => leagueNightKey(match.date) ?? '';
/** "October 15", the league night. */
const day = (match: NamedMatch): string => format(leagueDayDate(nightOf(match)), 'MMMM d');
const when = (match: NamedMatch): string =>
  match.playoff ? 'in the playoffs' : `on ${day(match)}`;

const TIER_NAMES = {
  competitive: 'Competitive',
  intermediate: 'Intermediate',
  recreational: 'Recreational',
} as const;

const tierOf = (divisionName: string | null): keyof typeof TIER_NAMES | null =>
  isHiddenDivisionName(divisionName) ? null : categorizeDivision(divisionName);

const titleName = (divisionName: string | null): string => {
  const tier = tierOf(divisionName);
  return tier ? `the ${TIER_NAMES[tier]} title` : 'their division';
};

/** The title, counted up to that season: later titles never change an old card. */
const findTitle = ({ source, season, teamName, matches }: MomentInput): SeasonCardOption[] => {
  const tier = tierOf(season.divisionName);
  if (!season.isChampion || !tier || !season.startDate) return [];
  const upToThen = source.seasons.filter(
    (other) =>
      other.isChampion &&
      tierOf(other.divisionName) === tier &&
      (other.id === season.id || (other.startDate ?? '') < (season.startDate as string))
  ).length;
  const finals = matches.filter((match) => match.playoff?.isFinal).filter(canTell);
  const [first] = finals;
  const wonThemAll = first && finals.every((match) => match.result === 'W');
  const place = upToThen === 1 ? 'first' : formatOrdinal(upToThen);
  return [
    {
      key: 'title',
      label: 'The title',
      headline: `${capital(place)} ${TIER_NAMES[tier]} title.`,
      text: wonThemAll
        ? `${teamName} beat ${first.opponentName} ${list(finals.map(score))} in the ${season.name} ${finals.length > 1 ? 'finals' : 'final'}.`
        : `${teamName} won ${titleName(season.divisionName)} in ${season.name}.`,
      treatment: 'title',
      matchIds: finals.map((match) => match.id),
      link: null,
    },
  ];
};

/** Every regular-season match that went to Game 3, won. */
const findGameThrees = ({ teamName, matches }: MomentInput): SeasonCardOption[] => {
  const regular = matches.filter((match) => !match.playoff);
  const threes = regular.filter(wentThree);
  const isPerfect =
    regular.every((match) => match.games !== null) &&
    threes.length >= MIN_GAME_THREES &&
    threes.every((match) => match.result === 'W');
  if (!isPerfect) return [];
  return [
    {
      key: 'game-3',
      label: 'Game 3 record',
      headline: `${threes.length}–0 when it went to Game 3.`,
      text: `${capital(inWords(threes.length))} regular-season matches reached Game 3. ${teamName} won all of them.`,
      treatment: 'ledger',
      matchIds: threes.map((match) => match.id),
      link: null,
    },
  ];
};

/** "X went on to win the Recreational title.", or nothing. */
const laterTitle = (source: SeasonCardSource, match: Shown): string =>
  match.opponentId in source.champions
    ? ` ${match.opponentName} went on to win ${titleName(source.champions[match.opponentId])}.`
    : '';

/** The first win, when it came after a run of losses at the start. */
const findFirstWin = ({
  source,
  teamName,
  matches,
  compareLink,
}: MomentInput): SeasonCardOption[] => {
  const index = matches.findIndex((match) => match.result !== 'L');
  const match = matches[index];
  if (index < MIN_LOSSES_BEFORE_WIN || match.result !== 'W' || match.playoff) return [];
  // Two matches stored at one time: nobody can say which came first.
  const sharesTime = matches.some((other) => other !== match && other.date === match.date);
  if (!canTell(match) || !match.date || sharesTime) return [];

  const beatChampions = match.opponentId in source.champions;
  const shared = {
    text: `After ${inWords(index)} losses, ${teamName} beat ${match.opponentName} ${score(match)} ${when(match)}.${laterTitle(source, match)}`,
    treatment: 'strip',
    matchIds: [match.id],
    link: compareLink(match.opponentId),
  } as const;
  const moment = (key: string, label: string, headline: string): SeasonCardOption => ({
    ...shared,
    matchIds: [match.id],
    key,
    label,
    headline,
  });
  const verb = isSweep(match) ? 'swept' : 'beat';
  return [
    moment(
      'first-win',
      'First win',
      isSweep(match) ? 'The first win was a sweep.' : `First win, match ${inWords(index + 1)}.`
    ),
    // Only after the bracket closed: until then nobody is the champion.
    ...(beatChampions
      ? [
          moment(
            'first-win-ours',
            'First win, in our words',
            `Our first win? We ${verb} the champs.`
          ),
        ]
      : []),
  ];
};

/** A win over a team that took a title that season. */
const findWinOverChampions = ({
  source,
  teamName,
  matches,
  compareLink,
}: MomentInput): SeasonCardOption[] => {
  const match = matches
    .filter(canTell)
    .filter(({ result, opponentId }) => result === 'W' && opponentId in source.champions)
    .sort((a, b) => Number(isSweep(b)) - Number(isSweep(a)))[0];
  if (!match || match.playoff?.isFinal) return [];
  const tier = tierOf(source.champions[match.opponentId]);
  const verb = isSweep(match) ? 'swept' : 'beat';
  const shared = {
    text: `${teamName} beat ${match.opponentName} ${score(match)} ${when(match)}.${laterTitle(source, match)}`,
    treatment: 'strip' as const,
    matchIds: [match.id],
    link: compareLink(match.opponentId),
  };
  return [
    {
      ...shared,
      key: 'champions',
      label: 'Win over the champions',
      headline: `${teamName} ${verb} the ${tier ? `${TIER_NAMES[tier]} ` : ''}champions.`,
    },
    {
      ...shared,
      key: 'champions-ours',
      label: 'Win over the champions, in our words',
      headline: `We ${verb} the champs.`,
    },
  ];
};

const byNight = (matches: readonly NamedMatch[]): NamedMatch[][] => {
  const nights = new Map<string, NamedMatch[]>();
  for (const match of matches) {
    if (match.playoff || !match.date) continue;
    nights.set(nightOf(match), [...(nights.get(nightOf(match)) ?? []), match]);
  }
  return [...nights.values()];
};

const countThrees = (night: readonly NamedMatch[]) => night.filter(wentThree).length;

/** The best night with two or more matches, all won: the most wins, then the closest ones. */
const findBestNight = ({ teamName, matches }: MomentInput): SeasonCardOption[] => {
  const [night] = byNight(matches)
    .filter((played) => played.length > 1 && played.every((match) => match.result === 'W'))
    // One opponent or score that cannot be told, and the night is not told.
    .filter((played): played is Shown[] => played.every(canTell))
    .sort((a, b) => b.length - a.length || countThrees(b) - countThrees(a));
  if (!night) return [];
  const all = night.length === 2 ? 'both' : 'all';
  const isClose = countThrees(night) === night.length;
  return [
    {
      key: `night-${nightOf(night[0])}`,
      label: `The night of ${day(night[0])}`,
      headline: isClose
        ? `${capital(inWords(night.length))} matches, ${all} won 2–1.`
        : `${capital(inWords(night.length))} matches, ${inWords(night.length)} wins.`,
      text: `${teamName} beat ${list(night.map((match) => `${match.opponentName} ${score(match)}`))} on ${day(night[0])}.`,
      treatment: 'ledger',
      matchIds: night.map((match) => match.id),
      link: null,
    },
  ];
};

/** Facts with no praise in them, for a season with nothing above. */
const findPlainFacts = ({
  source,
  season,
  teamName,
  matches,
  compareLink,
}: MomentInput): SeasonCardOption[] => {
  const facts: SeasonCardOption[] = [];
  const told = matches.filter(canTell);
  const regular = told.filter((match) => match.date !== null);

  const startOf = new Map(source.seasons.map(({ id, startDate }) => [id, startDate]));
  const hadMet = (opponentId: string) =>
    source.matches.some(
      (match) =>
        match.opponentId === opponentId &&
        match.seasonId !== season.id &&
        // A season we cannot place may have been earlier.
        (startOf.get(match.seasonId ?? '') ?? '') < (season.startDate ?? '')
    );
  const first = regular.find((match) => !hadMet(match.opponentId));
  if (first) {
    const isTie = first.result === 'T';
    const winner = first.result === 'W' ? teamName : first.opponentName;
    const games = `${Math.max(...first.games)}–${Math.min(...first.games)}`;
    facts.push({
      key: 'first-meeting',
      label: 'A first matchup',
      headline: `First time against ${first.opponentName}.`,
      text: `The two teams had no earlier match on record. They met ${when(first)}, and ${isTie ? 'tied' : `${winner} won`} ${games}.`,
      treatment: 'ledger',
      matchIds: [first.id],
      link: compareLink(first.opponentId),
    });
  }

  const meetings = new Map<string, Shown[]>();
  for (const match of told) {
    meetings.set(match.opponentId, [...(meetings.get(match.opponentId) ?? []), match]);
  }
  const [repeat] = [...meetings.values()].sort((a, b) => b.length - a.length);
  if (repeat && repeat.length > 1) {
    const [{ opponentId, opponentName }] = repeat;
    facts.push({
      key: 'repeat',
      label: 'A repeat opponent',
      headline: `${capital(inWords(repeat.length))} matches with ${opponentName}.`,
      text: `${teamName} met ${opponentName} ${inWords(repeat.length)} times in ${season.name}: ${list(repeat.map((match) => `${score(match)} ${when(match)}`))}.`,
      treatment: 'ledger',
      matchIds: repeat.map((match) => match.id),
      link: compareLink(opponentId),
    });
  }

  const opening = byNight(matches)[0]?.filter(canTell) ?? [];
  if (opening.length > 0) {
    facts.push({
      key: 'opening-night',
      label: 'The first night',
      headline: `First night: ${day(opening[0])}.`,
      text: `${teamName} started ${season.name} against ${list(opening.map((match) => match.opponentName))}.`,
      treatment: 'ledger',
      matchIds: opening.map((match) => match.id),
      link: null,
    });
  }
  return facts;
};

/**
 * What a season's own results can say, the strongest first. Each one is a rule
 * over the rows, so a corrected score adds, changes or removes it. `plain` holds
 * facts for a season with none: a team without a win gets no made-up praise.
 */
export const findMoments = (
  input: MomentInput
): { moments: SeasonCardOption[]; plain: SeasonCardOption[] } => {
  const firstWin = findFirstWin(input);
  const overChampions = findWinOverChampions(input);
  const isSameMatch = firstWin[0]?.matchIds[0] === overChampions[0]?.matchIds[0];
  const moments = [
    ...findTitle(input),
    ...findGameThrees(input),
    ...firstWin,
    ...(isSameMatch ? [] : overChampions),
    ...findBestNight(input),
  ];
  return { moments, plain: moments.length > 0 ? [] : findPlainFacts(input) };
};
