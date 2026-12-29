import { playoffBracketHref } from '@/utils/history/bracketLinks';
import { formatOrdinal } from '@/utils/percentileUtils';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';
import type { MomentInput } from './moments';
import { canTell, capital, inWords, isSweep, score, shortId, type Shown, tierOf } from './words';

export const bracketLink = (
  { source, season, teamId }: MomentInput,
  match: NamedMatch | undefined
): SeasonCardOption['link'] => {
  const id = match?.playoff?.bracketId;
  return id && source.brackets[id]?.drawable
    ? { label: 'See the bracket', to: playoffBracketHref(season.id, id, teamId) }
    : null;
};

/** One bracket, one played final, and a known, completed score for every match. */
const singleFinal = ({ source, matches }: MomentInput) => {
  const played = matches.filter((match) => match.playoff);
  const complete = (match: NamedMatch): match is Shown =>
    canTell(match) &&
    (match.result === 'W'
      ? match.games[0] === 2 && [0, 1].includes(match.games[1])
      : match.result === 'L' && match.games[1] === 2 && [0, 1].includes(match.games[0]));
  if (!played.every(complete)) return null;
  const final = played.at(-1);
  const id = final?.playoff?.bracketId;
  const bracket = id ? source.brackets[id] : null;
  if (
    !bracket?.drawable ||
    !final?.playoff?.isFinal ||
    !bracket.rounds.finals?.length ||
    final.playoff.round !== bracket.rounds.finals[0] ||
    played.some((match) => match.playoff?.bracketId !== id) ||
    played.filter((match) => match.playoff?.isFinal).length !== 1 ||
    new Set(played.map(({ id }) => id)).size !== played.length
  )
    return null;
  return { bracket, final, played, before: played.slice(0, -1) };
};

const ordinals = 'zero first second third fourth fifth sixth seventh eighth ninth tenth'.split(' ');

/** A seeded champion that won every match through the entire winners' side. */
export const findUnbeatenRun = (input: MomentInput): SeasonCardOption[] => {
  const path = singleFinal(input);
  if (!path || !tierOf(input.season.divisionName) || input.season.isRunnerUp) return [];
  const { bracket, final, played, before } = path;
  const seed = bracket.seeds?.[input.teamId];
  const rounds = bracket.rounds.winners;
  if (
    !seed ||
    !Number.isSafeInteger(seed) ||
    seed < 2 ||
    !rounds?.length ||
    rounds.length !== before.length ||
    !before.every(
      (match, i) => match.playoff?.group === 'winners' && match.playoff.round === rounds[i]
    ) ||
    !played.every((match) => match.result === 'W')
  )
    return [];

  const seeded = `Seeded ${ordinals[seed] ?? formatOrdinal(seed)}.`;
  const lost = played.reduce((total, match) => total + match.games[1], 0);
  const games = `${played.length * 2}–${lost} in playoff games.`;
  const sweeps =
    before.length > 1 && before.every(isSweep) && !isSweep(final)
      ? `${capital(inWords(before.length))} sweeps`
      : null;
  return [
    {
      key: 'title-run',
      label: 'The unbeaten run',
      headline: `${seeded} Finished first.`,
      text: sweeps ? `${sweeps}. One deciding game. ${games}` : games,
      summary: `${seeded} ${sweeps ? `${sweeps}, then a ${score(final)} final.` : games}`,
      treatment: 'title',
      matchIds: played.map((match) => match.id),
      roles: { [final.id]: 'Won the title' },
      event: shortId(final.id),
      link: bracketLink(input, final),
    },
  ];
};

/** Only a losers' side finalist could have forced a reset by winning Game 3. */
export const findRunnerUp = (input: MomentInput): SeasonCardOption[] => {
  const { season, source, teamName } = input;
  if (!season.isRunnerUp || season.playoffRank !== 2 || source.season?.isChampion) return [];
  const path = singleFinal(input);
  if (!path) return [];
  const { before, bracket, final, played } = path;
  const losses = before.filter((match) => match.result === 'L');
  const last = before.at(-1);
  const tier = tierOf(season.divisionName);
  if (
    !tier ||
    tierOf(source.champions[final.opponentId] ?? null) !== tier ||
    bracket.rounds.finals.length !== 2 ||
    final.result !== 'L' ||
    final.games[0] !== 1 ||
    losses.length !== 1 ||
    losses[0].playoff?.group !== 'winners' ||
    last?.playoff?.group !== 'losers' ||
    last.playoff.round !== bracket.rounds.losers?.at(-1)
  )
    return [];
  return [
    {
      key: 'runner-up',
      label: 'The run to the final',
      headline: 'One game from forcing a reset.',
      text: `${teamName} came through the losers’ bracket and took ${final.opponentName} to Game 3 in the Grand Final.`,
      treatment: 'ledger',
      matchIds: played.map((match) => match.id),
      roles: { [last.id]: 'Reached the final' },
      event: shortId(final.id),
      link: bracketLink(input, final),
    },
  ];
};
