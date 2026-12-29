import { useOverdueClock } from '@/hooks/useOverdueClock';
import type { Match } from '@/types';
import { hasNightCome } from '@/utils/leagueNight';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';
import { isMatchOverdue } from '@/utils/myMatchNight';
import { pickTicketFocus, type TicketFocus } from '@/utils/ticketFocus';

import { type LiveCheck, useLiveProgressCheck } from './useLiveProgress';
import { useLiveScoredMatchIds } from './useLiveScoredMatchIds';

const NO_MATCHES: Match[] = [];

interface TicketLive {
  isKnown: boolean;
  /** Older matches on the selected night that need a report or confirmation. */
  overdueIds: ReadonlySet<string>;
  /** How far live scoring is, by match id. */
  liveProgress: ReadonlyMap<string, LiveProgress>;
  /** Which match gets the one prominent action. */
  focus: TicketFocus;
  /** A match of the night is being scored now. */
  isInPlay: boolean;
  /** Final matches scored here: their result opens the recorded games. */
  liveScoredIds: ReadonlySet<string>;
  /** Set when live scores could not be read and a match here may already be over. */
  failedCheck: LiveCheck | null;
}

/**
 * What live scoring says about a member's own matches. Home's "Your matches"
 * and the Schedule's "Your night" both read it here, so the same match says and
 * opens the same thing on both pages.
 */
export const useTicketLive = (
  /** The member's matches of one night, in time order. */
  matches: Match[],
  /** Older matches that still need a score, listed under the night. */
  overdue: Match[] = NO_MATCHES
): TicketLive => {
  const now = useOverdueClock(matches);
  const openMatches = [...matches, ...overdue].filter(isMatchOpenForScoring);
  const { liveProgress, failedCheck, isKnown } = useLiveProgressCheck(
    openMatches.map((match) => match.id)
  );
  const { liveScoredIds } = useLiveScoredMatchIds(
    matches.filter(isMatchCompleted).map((match) => match.id)
  );
  const focus = pickTicketFocus({ matches, liveProgress, isLiveKnown: isKnown, now });
  // A real game in progress keeps its Resume action, even after 16 hours.
  const overdueIds = new Set(
    matches
      .filter(
        (match) =>
          isMatchOverdue(match, now) &&
          (!liveProgress.has(match.id) || liveProgress.get(match.id)?.isDecided)
      )
      .map((match) => match.id)
  );
  return {
    isKnown,
    overdueIds,
    liveProgress,
    focus,
    isInPlay:
      focus.conflictIds.length > 0 ||
      (focus.primaryId !== null && liveProgress.has(focus.primaryId)),
    liveScoredIds,
    // A match on a night still to come cannot be over.
    failedCheck: openMatches.some((match) => hasNightCome(match.date)) ? failedCheck : null,
  };
};
