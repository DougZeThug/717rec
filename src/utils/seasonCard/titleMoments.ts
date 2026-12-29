/** What a season card can say about a title. Rules over the rows, for any team. */
import type { CardSeason } from '@/types/seasonCard';
import { teamPathHref } from '@/utils/history/bracketLinks';
import { formatOrdinal } from '@/utils/percentileUtils';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';
import type { MomentInput } from './moments';
import { bracketDenies, seasonMatches } from './trustBracket';
import {
  canTell,
  capital,
  day,
  inWords,
  isSweep,
  list,
  nightOf,
  placeInWords,
  runInWords,
  shortId,
  type Shown,
  TIER_NAMES,
  tierOf,
  titleName,
} from './words';

export const FORCED_RESET = 'Forced the reset';
const WON_TITLE = 'Won the title';

/** A stored place other than first says the flag may be wrong. */
const isConfirmed = ({ isChampion, playoffRank }: CardSeason): boolean =>
  isChampion && (playoffRank ?? 1) === 1;

/** The matches of this team in that bracket, with the full bracket under them. */
export const bracketLink = (
  { source, season, teamId }: MomentInput,
  match: NamedMatch | undefined
): SeasonCardOption['link'] => {
  const id = match?.playoff?.bracketId;
  return id && source.brackets[id]?.drawable
    ? { label: 'See the bracket', to: teamPathHref(season.id, id, teamId) }
    : null;
};

/** The titles up to that season: later ones never change an old card. */
const countTitles = ({ source, season }: MomentInput) => {
  const tier = tierOf(season.divisionName);
  const titles = source.seasons.filter(
    (other) =>
      other.isChampion &&
      (other.id === season.id || (other.startDate ?? '') < (season.startDate ?? ''))
  );
  const inTier = titles.filter((other) => tierOf(other.divisionName) === tier).length;
  return {
    inTier,
    isOnlyTier: inTier === titles.length,
    // An earlier title in a division nobody stored may belong to the count, and
    // one beside another stored place, or one that its own results deny, may be
    // no title.
    canCount: titles.every(
      (other) =>
        tierOf(other.divisionName) !== null &&
        isConfirmed(other) &&
        !other.isTitleInDoubt &&
        !bracketDenies(other, seasonMatches(source, other.id))
    ),
  };
};

/**
 * The two finals of a team that came through the losers' side, or null. Two
 * finals with the same score prove nothing alone. The bracket must have exactly
 * two rounds of finals, these matches must be the first and the last of them,
 * and the team must have lost once in that bracket, on the winners' side.
 */
const readReset = ({ source, matches }: MomentInput) => {
  const finals = matches.filter((match) => match.playoff?.isFinal);
  const [first, last] = finals;
  if (finals.length !== 2 || !canTell(first) || !canTell(last)) return null;

  const bracketId = first.playoff?.bracketId;
  const rounds = bracketId ? (source.brackets[bracketId]?.rounds.finals ?? []) : [];
  const areBothFinals =
    rounds.length === 2 &&
    last.playoff?.bracketId === bracketId &&
    first.playoff?.round === rounds[0] &&
    last.playoff?.round === rounds[1];
  const wonBoth =
    first.result === 'W' && last.result === 'W' && first.opponentId === last.opponentId;
  if (!areBothFinals || !wonBoth) return null;

  const notWon = matches.filter(
    (match) => match.playoff?.bracketId === bracketId && match.result !== 'W'
  );
  const [loss] = notWon;
  if (notWon.length !== 1 || loss.result !== 'L' || loss.playoff?.group !== 'winners') return null;
  return { first, last, wasSentByThem: loss.opponentId === first.opponentId };
};

/** The title itself, with the finals that won it. */
const findTitle = (input: MomentInput): SeasonCardOption[] => {
  const { source, season, teamName, matches } = input;
  const tier = tierOf(season.divisionName);
  if (!tier) return [];
  const { inTier, isOnlyTier, canCount } = countTitles(input);
  const title = titleName(source, season.divisionName);
  const shared = { key: 'title', label: 'The title', treatment: 'title' as const };
  const scope = isOnlyTier ? '' : `${TIER_NAMES[tier]} `;
  const nth = inTier === 1 ? `a first ${scope}title` : `${scope}title No. ${inTier}`;
  const prize = canCount ? nth : 'the title';

  const reset = readReset(input);
  if (reset) {
    const { first, last, wasSentByThem } = reset;
    const counted =
      inTier === 1
        ? `A first ${scope}title, in two finals.`
        : `${capital(inWords(inTier))} ${scope}titles. This one took two finals.`;
    const before = wasSentByThem
      ? `${first.opponentName} sent ${teamName} to the losers’ bracket. `
      : '';
    return [
      {
        ...shared,
        headline: canCount ? counted : 'This title took two finals.',
        text: `${before}${teamName} beat ${wasSentByThem ? 'them' : first.opponentName} to force a second final, then beat them again for ${title}.`,
        line: `Two finals for ${prize}.`,
        share: `Two ${isSweep(first) && isSweep(last) ? 'sweeps of' : 'wins over'} ${first.opponentName}.`,
        matchIds: [first.id, last.id],
        roles: { [first.id]: FORCED_RESET, [last.id]: WON_TITLE },
        link: bracketLink(input, first),
      },
    ];
  }

  const played = matches.filter((match) => match.playoff?.isFinal);
  const finals = played.filter(canTell);
  const [first] = finals;
  const wonThemAll =
    first &&
    finals.length === played.length &&
    finals.every(
      (match) =>
        match.result === 'W' &&
        match.opponentId === first.opponentId &&
        match.playoff?.bracketId === first.playoff?.bracketId
    );
  const place = inTier === 1 ? 'First' : formatOrdinal(inTier);
  return [
    {
      ...shared,
      headline: canCount ? `${place} ${TIER_NAMES[tier]} title.` : `${TIER_NAMES[tier]} champions.`,
      text: wonThemAll
        ? `${teamName} beat ${first.opponentName} in the ${season.name} ${finals.length > 1 ? 'finals' : 'final'}.`
        : `${teamName} won ${title} in ${season.name}.`,
      ...(wonThemAll && {
        share: `Won the final against ${first.opponentName}.`,
        line: `Beat ${first.opponentName} for ${prize}.`,
      }),
      matchIds: finals.map((match) => match.id),
      link: bracketLink(input, first),
    },
  ];
};

/**
 * The playoff matches of a team that won every one of them in one bracket, the
 * final last, or null. One match that cannot be told, and there is no run.
 */
const readUnbeatenRun = ({ matches }: MomentInput): Shown[] | null => {
  const playoffs = matches.filter((match) => match.playoff);
  const told = playoffs.filter(canTell);
  const bracketId = told[0]?.playoff?.bracketId;
  const wonBracket =
    Boolean(bracketId) &&
    told.length === playoffs.length &&
    told.every((match) => match.result === 'W' && match.playoff?.bracketId === bracketId) &&
    told.filter((match) => match.playoff?.isFinal).length === 1;
  return wonBracket ? told : null;
};

/**
 * A title from the lower half of the seeds, without a playoff loss. The seeds
 * must be stored for the whole bracket: a guess from the standings is no seed.
 */
const findSeedRun = (input: MomentInput): SeasonCardOption[] => {
  const { source, teamId, teamName, matches } = input;
  const run = readUnbeatenRun(input);
  const seeds = source.brackets[run?.[0].playoff?.bracketId ?? '']?.seeds ?? {};
  const seed = seeds[teamId];
  const isKnown = run?.every((match) => match.opponentId in seeds);
  if (!run || !isKnown || !seed || seed * 2 <= Object.keys(seeds).length) return [];

  const final = run[run.length - 1];
  const count = (result: string) =>
    matches.filter((match) => !match.playoff && match.result === result).length;
  const played = count('W') + count('L') > 0;
  const lost = run.reduce((sum, match) => sum + match.games[1], 0);
  const wonAll = `won ${run.length === 2 ? 'both' : `all ${inWords(run.length)}`} playoff matches`;
  const games =
    lost === 0 ? 'did not lose a game' : `lost ${inWords(lost)} game${lost === 1 ? '' : 's'}`;
  const seedOf = (match: Shown) => `No. ${seeds[match.opponentId]} seed`;
  return [
    {
      key: 'title-seed',
      label: 'The run from a low seed',
      headline: `Seeded ${placeInWords(seed)}. Finished first.`,
      text: `${teamName} ${played ? `went ${count('W')}–${count('L')} in the regular season, then ` : ''}${wonAll}. They ${games} there.`,
      share: runInWords(run),
      line: `Seeded ${placeInWords(seed)}. ${runInWords(run)}`,
      treatment: 'title',
      matchIds: run.map((match) => match.id),
      roles: Object.fromEntries(
        run.map((match) => [
          match.id,
          match === final ? `${seedOf(match)}. ${WON_TITLE}` : seedOf(match),
        ])
      ),
      deciderId: final.id,
      link: bracketLink(input, final),
    },
  ];
};

/**
 * A title won against the very teams that swept this one before. Every playoff
 * opponent (two or more) must have won every regular-season match with the team
 * 2–0, each on a stored date, and the team must have won every playoff match.
 */
const findAnswer = (input: MomentInput): SeasonCardOption[] => {
  const { source, season, teamName, matches } = input;
  const told = readUnbeatenRun(input);
  if (!told) return [];

  const beaten = new Map(told.map((match) => [match.opponentId, match.opponentName]));
  const before = matches.filter(
    (match) => !match.playoff && match.opponentId !== null && beaten.has(match.opponentId)
  );
  const sweptUs = (match: NamedMatch): match is Shown =>
    canTell(match) &&
    match.date !== null &&
    match.result === 'L' &&
    match.games[0] === 0 &&
    match.games[1] === 2;
  const metThemAll = [...beaten.keys()].every((id) =>
    before.some((match) => match.opponentId === id)
  );
  if (beaten.size < 2 || !metThemAll || !before.every(sweptUs)) return [];

  const isBoth = beaten.size === 2;
  const all = isBoth ? 'both' : 'all';
  const count = isBoth ? 'both' : `all ${inWords(beaten.size)}`;
  const isOneNight = new Set(before.map(nightOf)).size === 1;
  const final = told[told.length - 1];
  // More than two names are a list, and the scores below name them all.
  const they = isBoth
    ? `${list([...beaten.values()])} both`
    : `All ${inWords(beaten.size)} playoff opponents`;
  const swept = `Swept by ${count}. Beat ${count} for the title.`;
  const shared = {
    line: swept,
    text: `${they} swept ${teamName} ${isOneNight ? `on ${day(before[0])}` : 'in the regular season'}. In the playoffs, ${teamName} beat them ${all} to win ${titleName(source, season.divisionName)}.`,
    treatment: 'title' as const,
    matchIds: told.map((match) => match.id),
    roles: { [final.id]: WON_TITLE },
    // The teams it was won against: with another one, it is another story.
    event: [...beaten.keys()].map(shortId).sort().join('-'),
    link: bracketLink(input, final),
  };
  return [
    {
      ...shared,
      key: 'title-answer-ours',
      label: 'The answer, in our words',
      headline: `They ${all} swept us. We beat ${count} for the title.`,
    },
    {
      ...shared,
      key: 'title-answer',
      label: 'The answer',
      headline: swept,
    },
  ];
};

/** The title moments of a season with a confirmed title, the most telling one first. */
export const findTitleMoments = (input: MomentInput): SeasonCardOption[] =>
  isConfirmed(input.season) && input.season.startDate
    ? [...findAnswer(input), ...findSeedRun(input), ...findTitle(input)]
    : [];
