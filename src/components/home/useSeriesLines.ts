import { useMemo } from 'react';

import { useBatchHeadToHead } from '@/hooks/useBatchHeadToHead';
import { isMatchCompleted } from '@/utils/matchStatus';
import { formatSeriesLine, type SeriesLine } from '@/utils/teamDetailsUtils/seriesLine';

import type { MatchWithOpponent, TeamInfo } from './myMatchesTypes';

/**
 * The series line of each match still to play on this card, keyed by match id.
 * One batched head-to-head read for the whole card (cached; it never runs per
 * row), started with the rows and never awaited by them. A past night, a held
 * finished night and a final row get no line. On a failed or slow read the
 * rows simply have none.
 */
export const useSeriesLines = (
  matches: MatchWithOpponent[],
  myTeam: TeamInfo,
  showSeries: boolean
): Map<string, SeriesLine | null> => {
  const upcoming = useMemo(
    () => (showSeries ? matches.filter(({ match }) => !isMatchCompleted(match)) : []),
    [matches, showSeries]
  );
  const pairs = useMemo(
    () => upcoming.map(({ opponent }) => ({ team1Id: myTeam.id, team2Id: opponent.id })),
    [upcoming, myTeam.id]
  );
  const { getHeadToHead } = useBatchHeadToHead(pairs, pairs.length > 0);

  return useMemo(() => {
    const lines = new Map<string, SeriesLine | null>();
    for (const { match, opponent } of upcoming) {
      const h2h = getHeadToHead(myTeam.id, opponent.id);
      lines.set(
        match.id,
        formatSeriesLine(h2h && { myWins: h2h.team1Wins, theirWins: h2h.team2Wins })
      );
    }
    return lines;
  }, [upcoming, getHeadToHead, myTeam.id]);
};
