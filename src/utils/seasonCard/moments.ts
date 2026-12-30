import type { CardMatch, CardSeason, SeasonCardSource } from '@/types/seasonCard';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';
import { findFinalRun } from './finalRun';
import { findPatterns, findTurns } from './seasonPatterns';
import { findTitleMoments } from './titleMoments';
import { recordOf } from './trustBracket';
import {
  canTell,
  capital,
  day,
  hasKnownPlace,
  inWords,
  isSweep,
  list,
  MIN_LOSSES_BEFORE_WIN,
  nightOf,
  openingLosses,
  score,
  shortDay,
  shortId,
  type Shown,
  soleTier,
  tierOf,
  titleName,
  wentThree,
  when,
} from './words';

/** Fewer matches than this that went to Game 3 is one night's luck. */
const MIN_GAME_THREES = 3;
/** Most nights have two matches: to win this many on one night is rare. */
const MIN_BIG_NIGHT = 3;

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
      alone: `${threes.length}–0 in regular-season matches that went to Game 3.`,
      text: 'In the regular season.',
      treatment: 'ledger',
      evidence: 'pattern',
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

/** The first win, when it came after a run of losses at the start. */
const findFirstWin = ({
  source,
  teamName,
  matches,
  compareLink,
}: MomentInput): SeasonCardOption[] => {
  const index = openingLosses(matches);
  const match = matches[index];
  if (index < MIN_LOSSES_BEFORE_WIN || match.result !== 'W' || !canTell(match)) return [];

  const beatChampions = match.opponentId in source.champions;
  const shared = {
    text: `After ${inWords(index)} losses, ${teamName} beat ${match.opponentName} ${score(match)} ${when(match)}.${laterTitle(source, match)}`,
    share: `It came against ${match.opponentName}, after ${inWords(index)} losses.`,
    treatment: 'strip',
    evidence: 'first-win',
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

const pastSeasons = (source: SeasonCardSource, season: CardSeason): CardSeason[] =>
  source.seasons.filter(({ startDate }) => (startDate ?? '') < (season.startDate ?? ''));

/** A match of no season, or of one the team has no record for: it can be from any time. */
const hasNoSeason = (source: SeasonCardSource, { seasonId }: CardMatch): boolean =>
  !source.seasons.some(({ id }) => id === seasonId);

/** True when the matches of every earlier season add up to its stored totals. */
const hasWholePast = (source: SeasonCardSource, season: CardSeason): boolean =>
  pastSeasons(source, season).every(({ id, matchWins, matchLosses }) => {
    const { wins, losses } = recordOf(source.matches.filter((match) => match.seasonId === id));
    return wins === matchWins && losses === matchLosses;
  });

const TIER_ORDER = ['recreational', 'intermediate', 'competitive'];

/** A champion of the team's own tier or a higher one: beating it says more. */
const isUpset = (season: CardSeason, championsOf: string | null): boolean => {
  const [ours, theirs] = [season.divisionName, championsOf].map((name) =>
    TIER_ORDER.indexOf(tierOf(name) ?? '')
  );
  return ours >= 0 && theirs >= ours;
};

/**
 * Every meeting with that champion up to this season, when the team won them
 * all and they came in more than one season. The whole record must be stored: a
 * match that is missing can be a loss.
 */
const findSeries = (
  { source, season, teamName, matches }: MomentInput,
  match: Shown
): Pick<SeasonCardOption, 'headline' | 'text' | 'share'> | null => {
  if (!hasWholePast(source, season) || source.matches.some((other) => hasNoSeason(source, other)))
    return null;
  const past = pastSeasons(source, season).flatMap(({ id, name }) =>
    source.matches
      .filter((other) => other.seasonId === id && other.opponentId === match.opponentId)
      .map((other) => ({ ...other, where: `in ${name}` }))
  );
  const now = matches
    .filter((other) => other.opponentId === match.opponentId)
    .map((other) => ({ ...other, where: when(other) }));
  const met = [...past.reverse(), ...now];
  if (past.length === 0 || met.some(({ result, games }) => result !== 'W' || !games)) return null;
  const tier = soleTier(source, source.champions[match.opponentId]);
  const times = met.length === 2 ? 'twice' : `${inWords(met.length)} times`;
  return {
    headline: `Played the ${tier ?? 'later'} champions ${times}. Won ${times}.`,
    text: `Every match on record up to ${season.name}: ${teamName} beat ${match.opponentName} ${list(met.map(({ games, where }) => `${games?.join('–')} ${where}`))}.${laterTitle(source, match)}`,
    share: `It is every match with ${match.opponentName} on record up to ${season.name}.`,
  };
};

/** A win over a team that took a title that season. */
const findWinOverChampions = (input: MomentInput): SeasonCardOption[] => {
  const { source, season, teamName, matches, compareLink } = input;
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
    treatment: 'strip',
    evidence: isUpset(season, source.champions[match.opponentId]) ? 'upset' : 'win',
    matchIds: [match.id],
    event: shortId(match.id),
    link: compareLink(match.opponentId),
  } as const;
  const moment = (option: Pick<SeasonCardOption, 'key' | 'label' | 'headline'>) => ({
    ...shared,
    matchIds: [match.id],
    ...option,
  });
  const series = findSeries(input, match);
  return [
    ...(series
      ? [
          moment({
            key: 'champions-series',
            label: 'Every match with the champions',
            ...series,
          }),
        ]
      : []),
    moment({
      key: 'champions',
      label: 'Win over the champions',
      headline: tier
        ? `${teamName} ${verb} the ${tier} champions.`
        : `${teamName} ${verb} a division champion.`,
    }),
    moment({
      key: 'champions-ours',
      label: 'Win over the champions, in our words',
      headline: `We ${verb} the champs.`,
    }),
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
const findBestNight = ({ source, teamName, matches }: MomentInput): SeasonCardOption[] => {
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
  const wins = `${inWords(night.length)} ${night.every(isSweep) ? 'sweeps' : 'wins'}`;
  const champion = night.find(({ opponentId }) => opponentId in source.champions);
  const headline = isClose
    ? `${capital(inWords(night.length))} matches, ${all} won 2–1.`
    : `${capital(inWords(night.length))} matches, ${wins}.`;
  return [
    {
      key: `night-${nightOf(night[0])}`,
      label: `The night of ${day(night[0])}`,
      headline,
      // The team page has the record of the whole season under it: the night says its date.
      alone: `${shortDay(night[0])}. ${headline}`,
      text: `${teamName} beat ${names} on ${day(night[0])}.${champion ? laterTitle(source, champion) : ''}`,
      share: `Against ${names}.`,
      treatment: 'ledger',
      evidence: night.length >= MIN_BIG_NIGHT ? 'big-night' : 'night',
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

  const earlier = pastSeasons(source, season);
  const earlierIds = new Set(earlier.map(({ id }) => id));
  const metBefore = new Set(
    source.matches
      .filter((match) => hasNoSeason(source, match) || earlierIds.has(match.seasonId ?? ''))
      .map(({ opponentId }) => opponentId)
  );
  const first = matches.find(
    (match, index): match is Shown =>
      canTell(match) &&
      !metBefore.has(match.opponentId) &&
      hasKnownPlace(matches, match) &&
      !matches.slice(0, index).some(({ opponentId }) => opponentId === match.opponentId)
  );
  if (first && hasWholePast(source, season)) {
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
 * What a season's own results can say: the menu, in one fixed order. Which of
 * them the card opens with is another question (chooseLead). Each one is a rule
 * over the rows, so a corrected score adds, changes or removes it. `plain` holds
 * facts for a season with no such wins: a team without a win gets no made-up praise.
 */
export const findMoments = (
  input: MomentInput
): { moments: SeasonCardOption[]; plain: SeasonCardOption[] } => {
  const firstWin = findFirstWin(input);
  const overChampions = findWinOverChampions(input);
  const isSameMatch = firstWin[0]?.matchIds[0] === overChampions[0]?.matchIds[0];
  const threes = findGameThrees(input);
  const wins = [...firstWin, ...(isSameMatch ? [] : overChampions), ...findBestNight(input)];
  const ending = [...findTitleMoments(input), ...findFinalRun(input)];
  // A bad season can turn at the end and still have no story of its own.
  const plain = [...ending, ...threes, ...wins].length > 0 ? [] : findPlainFacts(input);
  const moments = [...ending, ...findTurns(input), ...threes, ...findPatterns(input), ...wins];
  return { moments, plain };
};
