/** What a whole season can show, where one match cannot. Rules over the rows. */
import { lastSeasonFinish } from '@/utils/teamDetailsUtils/lastSeason';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';
import type { MomentInput } from './moments';
import { bracketLink } from './titleMoments';
import { recordOf } from './trustBracket';
import {
  canTell,
  capital,
  day,
  eventOf,
  inWords,
  isSweep,
  list,
  openingLosses,
  score,
  type Shown,
  soleTier,
  wentThree,
} from './words';

/** A bad start of this many losses is worth a "from here to there". */
const MIN_BAD_START = 4;
/** More wins in a row than two usual nights hold. */
const MIN_STREAK = 5;
/** As many losses by one game make a pattern, when they are half of all losses. */
const MIN_CLOSE_LOSSES = 5;

/** The match that ends a run in third place: the last one before the final. */
const isLosersFinal = ({ source }: MomentInput, { playoff }: NamedMatch): boolean => {
  const rounds = source.brackets[playoff?.bracketId ?? '']?.rounds;
  return playoff?.group === 'losers' && playoff.round === rounds?.losers?.at(-1);
};

/** "beat Double Trouble 2–0 and 2–1", each opponent once, or "swept" them all. */
const beatenInWords = (wins: readonly Shown[]): string => {
  const names = [...new Set(wins.map((match) => match.opponentName))];
  if (names.length === wins.length && wins.every(isSweep)) return `swept ${list(names)}`;
  const beaten = list(
    names.map((name) => {
      const scores = wins.filter((match) => match.opponentName === name).map(score);
      return `${name} ${list(scores)}`;
    })
  );
  return `beat ${beaten}`;
};

/**
 * Third place after a losing regular season. The stored place alone is not
 * enough: the team's last playoff match must be the losers' final of the bracket.
 */
const findThirdPlace = (input: MomentInput): SeasonCardOption[] => {
  const { source, season, teamName, matches } = input;
  if (lastSeasonFinish(season) !== 'Third place') return [];
  const { wins, losses } = recordOf(matches.filter((match) => !match.playoff));
  const playoffs = matches.filter((match) => match.playoff);
  const run = playoffs.filter(canTell);
  const last = run.at(-1);
  const won = run.filter((match) => match.result === 'W');
  if (wins >= losses || !last || run.length !== playoffs.length || won.length === 0) return [];
  if (last.result !== 'L' || !isLosersFinal(input, last)) return [];
  const size = Object.keys(source.brackets[last.playoff?.bracketId ?? '']?.seeds ?? {}).length;
  return [
    {
      key: 'third-place',
      label: 'The way to third place',
      headline: `${wins}–${losses} going in. Third place coming out.`,
      text: `${teamName} ${beatenInWords(won)} in the playoffs and finished third${size > 0 ? ` of ${inWords(size)}` : ''}.`,
      share: `${capital(inWords(won.length))} playoff win${won.length === 1 ? '' : 's'}, over ${list([...new Set(won.map((match) => match.opponentName))])}.`,
      treatment: 'strip',
      evidence: 'turn',
      matchIds: won.map((match) => match.id),
      link: bracketLink(input, last),
    },
  ];
};

const asRecord = ({ wins, losses }: ReturnType<typeof recordOf>): string => `${wins}–${losses}`;

/** A season that began with losses only, and still did not end under even. */
const findTurnaround = ({ season, teamName, matches }: MomentInput): SeasonCardOption[] => {
  const start = openingLosses(matches);
  const after = recordOf(matches.slice(start));
  if (start < MIN_BAD_START || season.matchWins < season.matchLosses) return [];
  const rest = `went ${asRecord(after)}`;
  const regular = matches.filter((match) => !match.playoff);
  const playoffs = matches.filter((match) => match.playoff);
  const wholeWay = playoffs.length > 0 ? ', playoffs included' : '';
  // The match after the losses can be a tie.
  const isWin = matches[start].result === 'W';
  const part = (title: string, played: readonly NamedMatch[]) => ({
    title: `${title}: ${asRecord(recordOf(played))}`,
    matchIds: played.map((match) => match.id),
  });
  return [
    {
      key: 'turnaround',
      label: 'The turnaround',
      headline: `0–${start} to start. ${season.matchWins}–${season.matchLosses} at the end.`,
      text: isWin
        ? `The first win came in match ${inWords(start + 1)}. From there ${teamName} ${rest}${wholeWay}.`
        : `After the first ${inWords(start)} matches, ${teamName} ${rest}${wholeWay}.`,
      share: `After that start they ${rest}.`,
      treatment: 'strip',
      evidence: 'turn',
      matchIds: [matches[start].id],
      mark: isWin ? 'First win' : undefined,
      proof: {
        label: `See the 0–${start} start and the ${asRecord(after)} after it`,
        parts: [
          part('The start', regular.slice(0, start)),
          part('The rest of the regular season', regular.slice(start)),
          ...(playoffs.length > 0 ? [part('Playoffs', playoffs)] : []),
        ],
      },
      event: eventOf(matches[start]),
      link: null,
    },
  ];
};

/** The bad starts and seasons that turned. */
export const findTurns = (input: MomentInput): SeasonCardOption[] => {
  const third = findThirdPlace(input);
  // A runner-up tells its bad start with the way to the final (finalRun.ts).
  const isSecond = lastSeasonFinish(input.season) === 'Runner-up';
  return [...third, ...(isSecond ? [] : findTurnaround(input))];
};

/** The matches the strip marks, and the same ones to open under it. */
const withProof = (label: string, matches: readonly NamedMatch[]) => {
  const matchIds = matches.map((match) => match.id);
  return { matchIds, proof: { label, parts: [{ title: null, matchIds }] } };
};

/** The longest run of regular-season wins, when the order of every match is known. */
const findStreak = ({ source, matches }: MomentInput): SeasonCardOption[] => {
  const regular = matches.filter((match) => !match.playoff);
  const isInOrder =
    regular.every((match) => match.date) &&
    new Set(regular.map((match) => match.date)).size === regular.length;
  if (!isInOrder) return [];

  let run: NamedMatch[] = [];
  let best: NamedMatch[] = [];
  for (const match of regular) {
    run = match.result === 'W' ? [...run, match] : [];
    if (run.length > best.length) best = run;
  }
  const last = best.at(-1);
  if (best.length < MIN_STREAK || !last) return [];
  const count = capital(inWords(best.length));
  const isInside = last !== regular.at(-1) && best[0] !== regular[0];
  let headline = `${count} wins in a row.`;
  if (last === regular.at(-1))
    headline = `Won the last ${inWords(best.length)} of the regular season.`;
  if (best[0] === regular[0]) headline = `${best.length}–0 to start the season.`;

  const champion = best.filter(canTell).find(({ opponentId }) => opponentId in source.champions);
  const tier = champion ? soleTier(source, source.champions[champion.opponentId]) : null;
  const title = tier ? `the ${tier} champions` : 'a division champion';
  const included = champion
    ? ` It included a win over ${champion.opponentName}, later ${title}.`
    : '';
  const [from, to] = [day(best[0]), day(last)];
  const span = from === to ? `on ${from}` : `from ${from} to ${to}`;
  return [
    {
      key: 'streak',
      label: 'The winning run',
      headline,
      alone: isInside ? `${count} regular-season wins in a row.` : undefined,
      text: `The run went ${span}.${included}`,
      share: `${capital(span)}.`,
      treatment: 'strip',
      evidence: 'pattern',
      ...withProof(`See the ${inWords(best.length)} wins`, best),
      event: eventOf(best[0]),
      link: null,
    },
  ];
};

/** A losing season in which half of the losses, or more, went to the last game. */
const findCloseLosses = ({ season, teamName, matches }: MomentInput): SeasonCardOption[] => {
  const lost = matches.filter((match) => match.result === 'L');
  const close = lost.filter(wentThree);
  const isPattern =
    lost.every((match) => match.games) &&
    season.matchLosses > season.matchWins &&
    close.length >= MIN_CLOSE_LOSSES &&
    close.length * 2 >= lost.length;
  if (!isPattern) return [];
  return [
    {
      key: 'close-losses',
      label: 'The close losses',
      headline: `One game short, ${inWords(close.length)} times.`,
      alone: `One game short in ${close.length === lost.length ? 'all' : `${inWords(close.length)} of`} ${inWords(lost.length)} losses.`,
      text: `${teamName} lost ${inWords(lost.length)} matches. ${capital(inWords(close.length))} of them went to Game 3.`,
      share: `Each of the ${inWords(close.length)} went to Game 3.`,
      treatment: 'strip',
      evidence: 'pattern',
      ...withProof(`See the ${inWords(close.length)} close losses`, close),
      link: null,
    },
  ];
};

export const findPatterns = (input: MomentInput): SeasonCardOption[] => [
  ...findStreak(input),
  ...findCloseLosses(input),
];
