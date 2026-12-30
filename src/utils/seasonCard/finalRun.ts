/** What a season card can say about a team that played in the final and lost it. */
import { lastSeasonFinish } from '@/utils/teamDetailsUtils/lastSeason';

import type { SeasonCardOption } from './buildSeasonCard';
import type { MomentInput } from './moments';
import { bracketLink, FORCED_RESET } from './titleMoments';
import {
  canTell,
  inWords,
  isSweep,
  list,
  MIN_LOSSES_BEFORE_WIN,
  openingLosses,
  type Shown,
  winsInWords,
} from './words';

/** Lost 1–2: the last game of the match decided it. */
const wasOneGameShort = ({ games }: Shown): boolean => games[0] === 1 && games[1] === 2;

const lostBefore = (matches: readonly Shown[]) => matches.filter((match) => match.result !== 'W');

/**
 * How a team that lost once on the winners' side came back to the final: with a
 * win over the team that had sent it down, with wins over one same opponent, or
 * with a row of wins. `loss` is its only match before the final that it did not win.
 */
const tellWayBack = (teamName: string, before: readonly Shown[], loss: Shown) => {
  const since = before.slice(before.indexOf(loss) + 1);
  const sent = `${loss.opponentName} ${loss.games[0] === 0 ? 'swept' : 'beat'} ${teamName} in the winners’ bracket.`;
  const rematch = since.filter((match) => match.opponentId === loss.opponentId).at(-1);
  if (rematch) {
    const isLast = rematch === since.at(-1);
    return {
      text: `${sent} ${teamName} ${isSweep(rematch) ? 'swept' : 'beat'} them in the rematch ${isLast ? 'to reach the final' : 'on the way to the final'}.`,
      share: `They beat ${loss.opponentName} in the rematch ${isLast ? 'to get there' : 'on the way'}.`,
      keyIds: [loss.id, rematch.id],
    };
  }
  const won = before.filter((match) => match !== loss);
  const [{ opponentName }] = won;
  const verb = won.every(isSweep) ? 'swept' : 'beat';
  if (won.length > 1 && won.every((match) => match.opponentId === won[0].opponentId)) {
    const times = won.length === 2 ? 'twice' : `${inWords(won.length)} times`;
    return { text: `${teamName} ${verb} ${opponentName} ${times} on the way to the final.` };
  }
  const row =
    since.length > 1 ? `won ${inWords(since.length)} in a row` : `beat ${since[0]?.opponentName}`;
  return { text: `${sent} ${teamName} then ${row} to reach the final.`, keyIds: [loss.id] };
};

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
  // The final comes after a win: with no match after the loss, one is missing.
  const cameBack =
    earlier.length === 1 &&
    earlier[0].result === 'L' &&
    earlier[0].playoff?.group === 'winners' &&
    before.at(-1) !== earlier[0];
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

  const back = cameBack ? tellWayBack(teamName, before, earlier[0]) : null;
  let text = `${teamName} reached the final of the ${season.name} playoffs.`;
  let share = `The final was against ${last.opponentName}.`;
  if (back && (forcedIt || couldForceIt)) {
    // One win there was never the title: say what it was worth, in few words.
    const worth = forcedIt
      ? 'They won it to force a second one, and lost that.'
      : 'A win there would only have forced a second final.';
    text = `${back.text} ${worth}`;
    share = back.share ?? share;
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
      keyIds: back?.keyIds,
      prizes: forcedIt ? { [first.id]: FORCED_RESET } : undefined,
      link: bracketLink(input, last),
    },
  ];
};
