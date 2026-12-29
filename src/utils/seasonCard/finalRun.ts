/** What a season card can say about a team that played in the final and lost it. */
import { lastSeasonFinish } from '@/utils/teamDetailsUtils/lastSeason';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';
import type { MomentInput } from './moments';
import { bracketLink, FORCED_RESET } from './titleMoments';
import {
  canTell,
  isSweep,
  list,
  MIN_LOSSES_BEFORE_WIN,
  openingLosses,
  type Shown,
  winsInWords,
} from './words';

/** Lost 1–2: the last game of the match decided it. */
const wasOneGameShort = ({ games }: Shown): boolean => games[0] === 1 && games[1] === 2;

const lostBefore = (matches: readonly NamedMatch[]) =>
  matches.filter((match) => match.result !== 'W');

/**
 * The run of a runner-up to the final. Every playoff match must be known, all
 * in one bracket, and the last of them must be a final that the team lost. "One
 * game from" is said only of a Game 3, and only when the bracket shows what a win
 * there was worth.
 */
export const findFinalRun = (input: MomentInput): SeasonCardOption[] => {
  const { source, season, teamName, matches } = input;
  if (lastSeasonFinish(season) !== 'Runner-up') return [];
  const playoffs = matches.filter((match) => match.playoff);
  const run = playoffs.filter(canTell);
  const last = run.at(-1);
  const bracketId = last?.playoff?.bracketId;
  if (!last || !bracketId || last.result !== 'L' || !last.playoff?.isFinal) return [];
  if (run.length !== playoffs.length) return [];
  if (run.some((match) => match.playoff?.bracketId !== bracketId)) return [];

  const finals = run.filter((match) => match.playoff?.isFinal);
  const [first] = finals;
  const before = run.filter((match) => !match.playoff?.isFinal);
  const earlier = lostBefore(before);
  const isUnbeaten = earlier.length === 0;
  const lostEveryFinal = finals.every(
    (match) => match.result === 'L' && match.opponentId === last.opponentId
  );
  const cameBack =
    earlier.length === 1 && earlier[0].result === 'L' && earlier[0].playoff?.group === 'winners';
  const finalRounds = source.brackets[bracketId]?.rounds.finals?.length;
  const forcedIt = cameBack && finals.length === 2 && first.result === 'W';
  const couldForceIt = cameBack && finals.length === 1 && finalRounds === 2;
  // A team from the losers' side that lost the only stored final proves nothing:
  // some old brackets do not keep the second final that a win would have forced.
  const wasForTitle = finals.length === 2 || (isUnbeaten && finalRounds === 1);

  const isOneShort = wasOneGameShort(last) && (wasForTitle || couldForceIt);
  const start = openingLosses(matches);
  let headline = 'All the way to the final.';
  if (isUnbeaten && before.length > 1) headline = `${winsInWords(before)} to the final.`;
  if (isOneShort) {
    headline = wasForTitle ? 'One game from the title.' : 'One game from forcing a reset.';
  }
  if (start >= MIN_LOSSES_BEFORE_WIN) {
    headline = `0–${start} to start. Then ${wasOneGameShort(last) ? 'Game 3 of ' : ''}the final.`;
  }

  const back = `${teamName} came back through the losers’ bracket`;
  let text = `${teamName} reached the final of the ${season.name} playoffs.`;
  let share = `The final was against ${last.opponentName}.`;
  if (forcedIt) text = `${back} and forced a second final.`;
  if (couldForceIt) {
    text = `${back} to the Grand Final. A win would have forced a second final. They still needed another win for the title.`;
  }
  if (isUnbeaten && before.length > 0 && lostEveryFinal) {
    const names = list([...new Set(before.map((match) => match.opponentName))]);
    const won = finals.length > 1 ? 'won both finals' : 'won the final';
    text = `${teamName} ${before.every(isSweep) ? 'swept' : 'beat'} ${names} to get there. ${last.opponentName} ${won}.`;
    share = `${last.opponentName} ${won}.`;
  }
  return [
    {
      key: 'final-run',
      label: 'The run to the final',
      headline,
      text,
      share,
      treatment: 'ledger',
      evidence: 'final',
      matchIds: run.map((match) => match.id),
      prizes: forcedIt ? { [first.id]: FORCED_RESET } : undefined,
      link: bracketLink(input, last),
    },
  ];
};
