/** What a season card can say about a team that played in the final and lost it. */
import { lastSeasonFinish } from '@/utils/teamDetailsUtils/lastSeason';

import type { NamedMatch, SeasonCardOption } from './buildSeasonCard';
import type { MomentInput } from './moments';
import { bracketLink, FORCED_RESET } from './titleMoments';
import { canTell, type Shown } from './words';

/** Lost 1–2: the last game of the match decided it. */
const wasOneGameShort = ({ games }: Shown): boolean => games[0] === 1 && games[1] === 2;

const lostBefore = (matches: readonly NamedMatch[]) =>
  matches.filter((match) => match.result !== 'W');

/**
 * The run of a runner-up to the final. Every playoff match must be known, all
 * in one bracket, and the last of them must be a final that the team lost. "One
 * game from" is said only of a Game 3, and of a second final only where the
 * bracket has a place for one.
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
  const earlier = lostBefore(run.filter((match) => !match.playoff?.isFinal));
  const cameBack =
    earlier.length === 1 && earlier[0].result === 'L' && earlier[0].playoff?.group === 'winners';
  const hasSecondFinal = source.brackets[bracketId]?.rounds.finals?.length === 2;
  const forcedIt = cameBack && finals.length === 2 && first.result === 'W';
  const couldForceIt = cameBack && finals.length === 1 && hasSecondFinal;

  const prize = couldForceIt ? 'forcing a reset' : 'the title';
  const back = `${teamName} came back through the losers’ bracket`;
  let text = `${teamName} reached the final of the ${season.name} playoffs.`;
  if (forcedIt) text = `${back} and forced a second final.`;
  if (couldForceIt) {
    text = `${back} to the Grand Final. A win there would have forced a second final.`;
  }
  return [
    {
      key: 'final-run',
      label: 'The run to the final',
      headline: wasOneGameShort(last) ? `One game from ${prize}.` : 'All the way to the final.',
      text,
      share: `The final was against ${last.opponentName}.`,
      treatment: 'ledger',
      matchIds: run.map((match) => match.id),
      roles: forcedIt ? { [first.id]: FORCED_RESET } : undefined,
      link: bracketLink(input, last),
    },
  ];
};
