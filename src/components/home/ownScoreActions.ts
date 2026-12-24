import { isMatchOpenForScoring } from '@/utils/matchStatus';

import type { MatchWithOpponent, TeamInfo } from './myMatchesTypes';

/** What Your matches has drawn, as useMyNextMatch reports it. */
interface MyMatchesCardState {
  isLoading: boolean;
  isError: boolean;
  hasTeamMembership: boolean;
  myTeam: TeamInfo | null;
  overdueMatches: MatchWithOpponent[];
}

const NO_IDS: ReadonlySet<string> = new Set();

/**
 * The member's own matches that Your matches already offers the score report
 * for: each "Score owed" line. An open row is not one of them: it has only live
 * scoring, so once its match is overdue (a 7:00 match, while the 8:30 one is
 * not) Pending Scores keeps its Report button. Only from loaded match data:
 * while the card loads, after a failed load, or for a visitor, nothing is
 * returned, so Pending Scores hides nothing.
 */
export const ownScoreActionIds = (card: MyMatchesCardState): ReadonlySet<string> => {
  const { myTeam } = card;
  if (card.isLoading || card.isError || !card.hasTeamMembership || !myTeam) return NO_IDS;
  const ids = new Set<string>();
  for (const { match } of card.overdueMatches) {
    const isOwn = match.team1Id === myTeam.id || match.team2Id === myTeam.id;
    if (isOwn && isMatchOpenForScoring(match)) ids.add(match.id);
  }
  return ids;
};
