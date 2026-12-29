import type { Match } from '@/types';
import { hasNightCome, leagueNightKey } from '@/utils/leagueNight';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { isMatchCompleted, isMatchOpenForScoring } from '@/utils/matchStatus';
import { pickTicketFocus, type TicketFocus } from '@/utils/ticketFocus';

import { type LiveCheck, useLiveProgressCheck } from './useLiveProgress';
import { useLiveScoredMatchIds } from './useLiveScoredMatchIds';

const NO_MATCHES: Match[] = [];

interface TicketLive {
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
  /** The first read of the live scores is still out: ask for no report yet. */
  isChecking: boolean;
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
  const openMatches = [...matches, ...overdue].filter(isMatchOpenForScoring);
  const { liveProgress, failedCheck, isKnown, isChecking } = useLiveProgressCheck(
    openMatches.map((match) => match.id)
  );
  const { liveScoredIds } = useLiveScoredMatchIds(
    matches.filter(isMatchCompleted).map((match) => match.id)
  );
  // A match of this night that turned 16 hours old can still be in play, and then
  // it comes before one that nobody started. An older night has no say here, and
  // with only owed matches left there is nothing to put first: play is over, and
  // each line has its own report and live scoring buttons.
  const nightKey = leagueNightKey(matches[0]?.date);
  const sameNight = overdue.filter(({ date }) => nightKey && leagueNightKey(date) === nightKey);
  const focus = pickTicketFocus({
    matches: [...sameNight, ...matches],
    liveProgress,
    isLiveKnown: isKnown,
  });
  return {
    liveProgress,
    focus,
    isInPlay:
      focus.conflictIds.length > 0 ||
      (focus.primaryId !== null && liveProgress.has(focus.primaryId)),
    liveScoredIds,
    // A match on a night still to come cannot be over.
    failedCheck: openMatches.some((match) => hasNightCome(match.date)) ? failedCheck : null,
    isChecking,
  };
};
