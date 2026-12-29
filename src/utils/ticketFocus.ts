import type { Match } from '@/types';
import { hasNightCome } from '@/utils/leagueNight';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { isMatchOpenForScoring } from '@/utils/matchStatus';
import { isMatchOverdue } from '@/utils/myMatchNight';

export interface TicketFocus {
  /** The one match whose action gets the colour. Null: no action stands out. */
  primaryId: string | null;
  /** The next match to play, marked "Up next". Null when that is not known. */
  upNextId: string | null;
  /** Matches being scored at the same time. The reader chooses, so none is primary. */
  conflictIds: readonly string[];
}

interface TicketFocusInput {
  /** The member's own matches of one night, in time order. */
  matches: readonly Match[];
  /** How far live scoring is, by match id. Missing: nobody started it. */
  liveProgress: ReadonlyMap<string, LiveProgress>;
  /** The last read of the live scores worked. If not, a match may already be over. */
  isLiveKnown: boolean;
  now?: Date;
}

export const NO_FOCUS: TicketFocus = { primaryId: null, upNextId: null, conflictIds: [] };

/**
 * Which match of the member's night gets the one prominent action.
 *
 * It only chooses emphasis. It never decides that a match is over, or who may
 * score: every row keeps its own action, and the row order does not change.
 *
 * 1. A match being scored now comes first, before the clock. With two of them
 *    the reader is asked which one.
 * 2. Before the night, or while live scores are unknown, nothing is promoted.
 * 3. Else the first match, in time order, that still needs a score. A match that
 *    waits for an admin has its games, so it is passed over. So is one that is
 *    16 hours old: its score is owed, and it is not next.
 */
export const pickTicketFocus = ({
  matches,
  liveProgress,
  isLiveKnown,
  now = new Date(),
}: TicketFocusInput): TicketFocus => {
  const toScore = matches.filter(
    (match) => isMatchOpenForScoring(match) && !liveProgress.get(match.id)?.isDecided
  );
  const inPlay = toScore.filter((match) => liveProgress.has(match.id));
  if (inPlay.length > 1) return { ...NO_FOCUS, conflictIds: inPlay.map((match) => match.id) };
  if (inPlay.length === 1) return { ...NO_FOCUS, primaryId: inPlay[0].id };

  const next = toScore.find((match) => !isMatchOverdue(match, now));
  if (!next || !isLiveKnown || !hasNightCome(next.date, now)) return NO_FOCUS;
  return { ...NO_FOCUS, primaryId: next.id, upNextId: next.id };
};
