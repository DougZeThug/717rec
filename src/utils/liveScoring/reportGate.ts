import { isMatchCompleted } from '@/utils/matchStatus';

/** What the league holds now for one match that is about to be reported. */
export interface MatchToReport {
  /** Null when the match left the schedule. */
  match: { team1_id: string | null; team2_id: string | null; iscompleted: boolean | null } | null;
  /** Live scoring has a winner, and an admin has not confirmed it yet. */
  isDecided: boolean;
}

/** Why a typed report may not go out. The text stays in the form for each one. */
export type ReportBlock = 'official' | 'changed' | 'noAccess' | 'awaiting' | 'sent';

export interface ReportAttempt {
  /** The two teams the form was opened for. */
  teamIds: readonly string[];
  isCorrection: boolean;
  /** A report of this reader for the match waits for review. */
  sent: boolean;
  /** Opened from the member's own card, and they may not score the match any more. */
  hasLostAccess: boolean;
}

/**
 * The one rule for whether a report may still be sent. The form reads it all the
 * time it is open, and once more, on a fresh answer, at the moment of sending.
 *
 * A correction is a second report on purpose, so a result in live scoring or an
 * earlier report does not stop it.
 */
export const readReportBlock = (
  now: MatchToReport | undefined,
  { teamIds, isCorrection, sent, hasLostAccess }: ReportAttempt
): ReportBlock | null => {
  if (now) {
    const { match } = now;
    if (match && isMatchCompleted(match)) return 'official';
    const teamsNow = [match?.team1_id, match?.team2_id];
    if (!teamIds.every((id) => teamsNow.includes(id))) return 'changed';
  }
  if (hasLostAccess) return 'noAccess';
  if (isCorrection) return null;
  if (now?.isDecided) return 'awaiting';
  return sent ? 'sent' : null;
};
