import type { CardSeason, SeasonCardSource } from '@/types/seasonCard';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';
import { findFinalRun } from './finalRun';
import { findTitleMoments } from './titleMoments';
import {
  canTell,
  capital,
  day,
  inWords,
  isSweep,
  list,
  nightOf,
  score,
  shortId,
  type Shown,
  soleTier,
  titleName,
  wentThree,
  when,
} from './words';

/** Fewer losses than this before a first win is an ordinary start. */
const MIN_LOSSES_BEFORE_WIN = 3;
/** Fewer matches than this that went to Game 3 is one night's luck. */
const MIN_GAME_THREES = 3;

export interface MomentInput {
  source: SeasonCardSource;
  season: CardSeason;
  teamId: string;
  teamName: string;
  /** The season in order; empty when the rows do not add up. */
  matches: readonly NamedMatch[];
  compareLink: (opponentId: string) => SeasonCardOption['link'];
}

/** Every regular-season match that went to Game 3, won. */
const findGameThrees = ({ matches }: MomentInput): SeasonCardOption[] => {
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
      text: 'In the regular season.',
      share: 'In the regular season.',
      treatment: 'ledger',
      matchIds: threes.map((match) => match.id),
      link: null,
    },
  ];
};

/** "X went on to win the Recreational title.", or nothing. */
const laterTitle = (source: SeasonCardSource, match: Shown): string =>
  match.opponentId in source.champions
    ? ` ${match.opponentName} went on to win ${titleName(source, source.champions[match.opponentId])}.`
    : '';

/**
 * True when the stored times say which regular-season match this one was. A
 * match with no date, or two at one time, leave the order open.
 */
export const hasKnownPlace = (matches: readonly NamedMatch[], match: NamedMatch): boolean => {
  const dates = matches.filter((other) => !other.playoff).map((other) => other.date);
  return !dates.includes(null) && dates.filter((date) => date === match.date).length === 1;
};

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
  if (!canTell(match) || !hasKnownPlace(matches, match)) return [];

  const beatChampions = match.opponentId in source.champions;
  const shared = {
    text: `After ${inWords(index)} losses, ${teamName} beat ${match.opponentName} ${score(match)} ${when(match)}.${laterTitle(source, match)}`,
    share: `It came against ${match.opponentName}, after ${inWords(index)} losses.`,
    treatment: 'strip',
    matchIds: [match.id],
    event: shortId(match.id),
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
    // The team's own words lead: a first win over the later champions is theirs alone.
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
    moment(
      'first-win',
      'First win',
      isSweep(match) ? 'The first win was a sweep.' : `First win, match ${inWords(index + 1)}.`
    ),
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
  const tier = soleTier(source, source.champions[match.opponentId]);
  const verb = isSweep(match) ? 'swept' : 'beat';
  const shared = {
    text: `${teamName} beat ${match.opponentName} ${score(match)} ${when(match)}.${laterTitle(source, match)}`,
    share: `It was ${match.opponentName}, ${when(match)}.`,
    treatment: 'strip' as const,
    matchIds: [match.id],
    event: shortId(match.id),
    link: compareLink(match.opponentId),
  };
  return [
    {
      ...shared,
      key: 'champions',
      label: 'Win over the champions',
      headline: tier
        ? `${teamName} ${verb} the ${tier} champions.`
        : `${teamName} ${verb} a division champion.`,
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

/** False with a match of no date: it can have been on any night, also the first one. */
const knowsEveryNight = (matches: readonly NamedMatch[]): boolean =>
  matches.every((match) => match.playoff || match.date);

/** The best night with two or more matches, all won: the most wins, then the closest ones. */
const findBestNight = ({ teamName, matches }: MomentInput): SeasonCardOption[] => {
  if (!knowsEveryNight(matches)) return [];
  const [night] = byNight(matches)
    .filter((played) => played.length > 1 && played.every((match) => match.result === 'W'))
    // One opponent or score that cannot be told, and the night is not told.
    .filter((played): played is Shown[] => played.every(canTell))
    .sort((a, b) => b.length - a.length || countThrees(b) - countThrees(a));
  if (!night) return [];
  const all = night.length === 2 ? 'both' : 'all';
  const isClose = countThrees(night) === night.length;
  const names = list(night.map((match) => match.opponentName));
  return [
    {
      key: `night-${nightOf(night[0])}`,
      label: `The night of ${day(night[0])}`,
      headline: isClose
        ? `${capital(inWords(night.length))} matches, ${all} won 2–1.`
        : `${capital(inWords(night.length))} matches, ${inWords(night.length)} wins.`,
      text: `${teamName} beat ${names} on ${day(night[0])}.`,
      share: `${day(night[0])}, against ${names}.`,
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

  // "No earlier match on record" needs the whole record: each earlier season's
  // matches must add up to its stored totals, and every match needs a date.
  const earlier = source.seasons.filter(
    ({ startDate }) => (startDate ?? '') < (season.startDate ?? '')
  );
  const isOnRecord = earlier.every(({ id, matchWins, matchLosses }) => {
    const results = source.matches.filter((match) => match.seasonId === id);
    const count = (result: string) => results.filter((match) => match.result === result).length;
    return count('W') === matchWins && count('L') === matchLosses;
  });
  const earlierIds = new Set(earlier.map(({ id }) => id));
  const metBefore = new Set(
    source.matches
      .filter(({ seasonId }) => !seasonId || earlierIds.has(seasonId))
      .map(({ opponentId }) => opponentId)
  );
  const first = matches.find(
    (match, index): match is Shown =>
      canTell(match) &&
      !metBefore.has(match.opponentId) &&
      hasKnownPlace(matches, match) &&
      !matches.slice(0, index).some(({ opponentId }) => opponentId === match.opponentId)
  );
  if (first && isOnRecord) {
    const isTie = first.result === 'T';
    const winner = first.result === 'W' ? teamName : first.opponentName;
    facts.push({
      key: 'first-meeting',
      label: 'A first matchup',
      headline: `First time against ${first.opponentName}.`,
      text: `The two teams had no earlier match on record. They met ${when(first)}, and ${isTie ? 'tied' : `${winner} won`}.`,
      share: `They met ${when(first)}.`,
      treatment: 'ledger',
      matchIds: [first.id],
      event: shortId(first.id),
      link: compareLink(first.opponentId),
    });
  }

  const meetings = new Map<string | null, NamedMatch[]>();
  for (const match of matches) {
    meetings.set(match.opponentId, [...(meetings.get(match.opponentId) ?? []), match]);
  }
  const [repeat] = [...meetings.values()]
    // One meeting that cannot be told would make the count wrong.
    .filter((met): met is Shown[] => met.length > 1 && met.every(canTell))
    .sort((a, b) => b.length - a.length);
  if (repeat) {
    const [{ opponentId, opponentName }] = repeat;
    facts.push({
      key: 'repeat',
      label: 'A repeat opponent',
      headline: `${capital(inWords(repeat.length))} matches with ${opponentName}.`,
      text: `${teamName} met ${opponentName} ${list([...new Set(repeat.map(when))])}.`,
      treatment: 'ledger',
      matchIds: repeat.map((match) => match.id),
      event: shortId(opponentId),
      link: compareLink(opponentId),
    });
  }

  const [opening] = knowsEveryNight(matches) ? byNight(matches) : [];
  if (opening?.every(canTell)) {
    const opponents = list(opening.map((match) => match.opponentName));
    facts.push({
      key: 'opening-night',
      label: 'The first night',
      headline: `First night: ${day(opening[0])}.`,
      text: `${teamName} started ${season.name} against ${opponents}.`,
      share: `Against ${opponents}.`,
      treatment: 'ledger',
      matchIds: opening.map((match) => match.id),
      event: nightOf(opening[0]),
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
    ...findTitleMoments(input),
    ...findGameThrees(input),
    ...firstWin,
    ...(isSameMatch ? [] : overChampions),
    ...findBestNight(input),
    // Last: a choice beside the wins, and the lead only where there is no other story.
    ...findFinalRun(input),
  ];
  return { moments, plain: moments.length > 0 ? [] : findPlainFacts(input) };
};
