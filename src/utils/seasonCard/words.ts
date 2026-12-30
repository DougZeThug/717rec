/** The words and small facts that every season-card sentence is made of. */
import { format } from 'date-fns';

import type { SeasonCardSource } from '@/types/seasonCard';
import { categorizeDivision } from '@/utils/career/calculateDivisionRecords';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { leagueDayDate, leagueNightKey } from '@/utils/leagueNight';
import { formatOrdinal } from '@/utils/percentileUtils';

import type { NamedMatch } from './buildSeasonCard';

export type Shown = NamedMatch & {
  opponentId: string;
  opponentName: string;
  games: [number, number];
};

/** A match a sentence can be written about: a known opponent and a known score. */
export const canTell = (match: NamedMatch): match is Shown =>
  match.opponentId !== null && match.opponentName !== null && match.games !== null;

const NUMBERS = 'no one two three four five six seven eight nine ten'.split(' ');
export const inWords = (count: number): string => NUMBERS[count] ?? String(count);
const PLACES =
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');
/** "seventh", or "13th" where the word would be long. */
export const placeInWords = (place: number): string => PLACES[place - 1] ?? formatOrdinal(place);
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const list = (parts: string[]): string =>
  parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;

export const score = ({ games }: Shown): string => `${games[0]}–${games[1]}`;
export const wentThree = (match: NamedMatch): boolean =>
  match.games !== null && Math.min(...match.games) === 1 && Math.max(...match.games) === 2;
/** 2–0, as the sweep rate counts it. */
export const isSweep = ({ games }: Shown): boolean => games[0] === 2 && games[1] === 0;

/** "Four sweeps", or "Four wins" when one of them went to Game 3. */
export const winsInWords = (wins: readonly Shown[]): string =>
  `${capital(inWords(wins.length))} ${wins.every(isSweep) ? 'sweep' : 'win'}${wins.length === 1 ? '' : 's'}`;

/** "Four sweeps, then a 2–1 final.", for a run of wins that ends in the final. */
export const runInWords = (run: readonly Shown[]): string => {
  const before = run.slice(0, -1);
  const final = run[run.length - 1];
  return before.length === 0
    ? `A ${score(final)} final.`
    : `${winsInWords(before)}, then a ${score(final)} final.`;
};

export const nightOf = (match: NamedMatch): string => leagueNightKey(match.date) ?? '';
/** "October 15", the league night. */
export const day = (match: NamedMatch): string => format(leagueDayDate(nightOf(match)), 'MMMM d');
/** "Oct 15", for a headline. */
export const shortDay = (match: NamedMatch): string =>
  format(leagueDayDate(nightOf(match)), 'MMM d');
/** A match row may have no date: then the sentence names no day. */
export const when = (match: NamedMatch): string => {
  if (match.playoff) return 'in the playoffs';
  return nightOf(match) ? `on ${day(match)}` : 'in the regular season';
};

export const TIER_NAMES = {
  competitive: 'Competitive',
  intermediate: 'Intermediate',
  recreational: 'Recreational',
} as const;

export const tierOf = (divisionName: string | null): keyof typeof TIER_NAMES | null =>
  isHiddenDivisionName(divisionName) ? null : categorizeDivision(divisionName);

/** The tier, when that season had one champion in it: two brackets can share a tier. */
export const soleTier = (source: SeasonCardSource, divisionName: string | null): string | null => {
  const tier = tierOf(divisionName);
  const champions = Object.values(source.champions).filter((name) => tierOf(name) === tier);
  return tier && champions.length < 2 ? TIER_NAMES[tier] : null;
};

export const titleName = (source: SeasonCardSource, divisionName: string | null): string => {
  const tier = soleTier(source, divisionName);
  return tier ? `the ${tier} title` : 'a division title';
};

/**
 * True when the stored times say which regular-season match this one was. A
 * match with no date, or two at one time, leave the order open.
 */
export const hasKnownPlace = (matches: readonly NamedMatch[], match: NamedMatch): boolean => {
  const dates = matches.filter((other) => !other.playoff).map((other) => other.date);
  return !dates.includes(null) && dates.filter((date) => date === match.date).length === 1;
};

/** Fewer losses than this before a first win is an ordinary start. */
export const MIN_LOSSES_BEFORE_WIN = 3;

/**
 * How many matches a team lost before its first other result. Zero when the
 * stored times do not say which match that was.
 */
export const openingLosses = (matches: readonly NamedMatch[]): number => {
  const count = matches.findIndex((match) => match.result !== 'L');
  const next = matches[count];
  return next && !next.playoff && hasKnownPlace(matches, next) ? count : 0;
};

/** Enough of an id to find a match in a card, and no more in a shared address. */
export const shortId = (id: string): string => id.slice(0, 8);
/** The match a story is about, for its address. None when its opponent has no name here: that id stays here. */
export const eventOf = (match: NamedMatch): string | undefined =>
  match.opponentId !== null && match.opponentName !== null ? shortId(match.id) : undefined;
