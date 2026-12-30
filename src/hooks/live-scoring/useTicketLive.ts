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
  /** The one owed match whose report gets the colour, when no other action has it. */
  leadReportId: string | null;
  /** Final matches scored here: their result opens the recorded games. */
  liveScoredIds: ReadonlySet<string>;
  /** Set when live scores could not be read and a match here may already be over. */
  failedCheck: LiveCheck | null;
  /** The matches with an answer about live scores. Ask for no report of another one. */
  checkedIds: ReadonlySet<string>;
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
  const { liveProgress, failedCheck, isKnown, checkedIds } = useLiveProgressCheck(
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
  // One coloured action on a card: Resume, then the next match to play, then a
  // report. With two reports owed, neither is ahead of the other.
  const toReport = overdue.filter(({ id }) => !liveProgress.get(id)?.isDecided);
  const isFree = isKnown && focus.primaryId === null && focus.conflictIds.length === 0;
  return {
    liveProgress,
    focus,
    leadReportId: isFree && toReport.length === 1 ? toReport[0].id : null,
    liveScoredIds,
    // A match on a night still to come cannot be over.
    failedCheck: openMatches.some((match) => hasNightCome(match.date)) ? failedCheck : null,
    checkedIds,
  };
};
