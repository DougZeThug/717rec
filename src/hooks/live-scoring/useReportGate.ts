import { onlineManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState } from 'react';

import type { PendingMatch } from '@/hooks/usePendingScoresMatches';
import { useReportsInReview } from '@/hooks/useReportsInReview';
import { LiveScoredMatchesService } from '@/services/liveScoring/LiveScoredMatchesService';
import { liveRefetchInterval } from '@/utils/leagueNight';
import { readReportBlock, type ReportBlock } from '@/utils/liveScoring/reportGate';

import { doneInTime } from './doneInTime';
import { useCanScoreMatch } from './useCanScoreMatch';

interface ReportGateInput {
  match: PendingMatch;
  isCorrection: boolean;
  /** Opened from the member's own card. Anyone may report from Pending Scores. */
  asMember: boolean;
}

/** Resolves at once with a signal, otherwise when the phone has one again. */
const untilOnline = (): Promise<void> =>
  new Promise((resolve) => {
    if (onlineManager.isOnline()) return resolve();
    const stop = onlineManager.subscribe((isOnline) => {
      if (!isOnline) return;
      stop();
      resolve();
    });
  });

/**
 * Whether the open report form may still send. A result can arrive while the
 * reader types, on another phone or from the league, so the match is read again
 * when the form opens, while it is open, and once more before anything is sent.
 */
export const useReportGate = ({ match, isCorrection, asMember }: ReportGateInput) => {
  const queryClient = useQueryClient();
  const queryKey = ['live-progress', 'to-report', match.id];
  const { data, refetch } = useQuery({
    queryKey,
    queryFn: () => LiveScoredMatchesService.fetchMatchToReport(match.id),
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchInterval: () => liveRefetchInterval(),
    meta: { silentFailure: true },
  });
  const { canScore, isLoading } = useCanScoreMatch({ ...match, iscompleted: false });
  const attempt = {
    teamIds: [match.team1_id, match.team2_id],
    isCorrection,
    sent: useReportsInReview().has(match.id),
    hasLostAccess: asMember && !canScore && !isLoading,
  };
  // The answer before a send takes a moment. What changed meanwhile counts too.
  const latest = useRef(attempt);
  useLayoutEffect(() => {
    latest.current = attempt;
  });
  /** The last press sent nothing, because the match could not be checked. */
  const [isUnchecked, setIsUnchecked] = useState(false);

  /**
   * Reads the match again. True when the report may go out now. Without a
   * signal the report waits, and the match is read when the signal is back:
   * a result can arrive in between.
   */
  const confirm = async (): Promise<boolean> => {
    setIsUnchecked(false);
    let isClear: boolean | null = null;
    await untilOnline();
    const readAgain = async () => {
      // The read from when the form opened can still be out. `refetch` would
      // join it, and it may be older than the result.
      await queryClient.cancelQueries({ queryKey, exact: true });
      const { data: now } = await refetch({ throwOnError: true });
      isClear = readReportBlock(now, latest.current) === null;
    };
    await doneInTime(readAgain());
    if (isClear === null) setIsUnchecked(true);
    return isClear === true;
  };

  const block: ReportBlock | null = readReportBlock(data, attempt);
  return { block, isUnchecked: isUnchecked && !block, confirm, canOpenGames: canScore };
};
