import { onlineManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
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

/** One press of Submit Report, until it is sent or stopped. */
interface Attempt {
  isStopped: boolean;
  /** Ends the wait it is in now. */
  wake: () => void;
}

/**
 * `offline` and `checking`: a press waits, and nothing was sent. The rest say
 * why the last press sent nothing.
 */
export type ReportPhase = 'idle' | 'offline' | 'checking' | 'unchecked' | 'stopped' | 'edited';

/** Resolves when the signal is as `wanted`, when `work` is done, or when the attempt stops. */
const untilSignal = (wanted: boolean, attempt: Attempt, work?: Promise<unknown>): Promise<void> =>
  new Promise((resolve) => {
    let unsubscribe: () => void = () => undefined;
    const finish = () => {
      unsubscribe();
      resolve();
    };
    unsubscribe = onlineManager.subscribe((isOnline) => {
      if (isOnline === wanted) finish();
    });
    attempt.wake = finish;
    if (onlineManager.isOnline() === wanted) finish();
    work?.then(finish, finish);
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
  const readerId = useAuth().user?.id;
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
  const [phase, setPhase] = useState<ReportPhase>('idle');
  const waiting = useRef<Attempt | null>(null);

  /** Drops the press that waits. It can never send after this. Does nothing once the report is out. */
  const stop = useCallback((why: 'stopped' | 'edited') => {
    const attempt = waiting.current;
    if (!attempt) return;
    waiting.current = null;
    attempt.isStopped = true;
    attempt.wake();
    setPhase(why);
  }, []);
  // A press belongs to one match, one kind of report and one reader.
  useEffect(() => () => stop('stopped'), [stop, match.id, isCorrection, readerId]);

  /** Reads the match again. Null: no answer in time, or no answer at all. */
  const checkMatch = async (press: Attempt): Promise<boolean | null> => {
    let isClear: boolean | null = null;
    const readAgain = async () => {
      // The read from when the form opened can still be out. `refetch` would
      // join it, and it may be older than the result.
      await queryClient.cancelQueries({ queryKey, exact: true });
      const { data: now } = await refetch({ throwOnError: true });
      isClear = readReportBlock(now, latest.current) === null;
    };
    await untilSignal(false, press, doneInTime(readAgain()));
    return isClear;
  };

  /**
   * True when the report may go out now, at this moment: the phone has a signal,
   * the match was just read and takes a report, and `isUnchanged` says the form
   * still holds what was submitted. Without a signal the press waits. A signal
   * lost during the read starts the wait again, because a result can arrive in
   * between.
   */
  const confirm = async (isUnchanged: () => boolean): Promise<boolean> => {
    stop('stopped');
    const press: Attempt = { isStopped: false, wake: () => undefined };
    waiting.current = press;
    let isClear: boolean | null;
    do {
      if (!onlineManager.isOnline()) {
        setPhase('offline');
        await untilSignal(true, press);
      }
      if (press.isStopped) return false;
      setPhase('checking');
      isClear = await checkMatch(press);
      if (press.isStopped) return false;
    } while (!onlineManager.isOnline());
    waiting.current = null;
    if (isClear === null) setPhase('unchecked');
    else setPhase(isUnchanged() ? 'idle' : 'edited');
    return isClear === true && isUnchanged();
  };

  const block: ReportBlock | null = readReportBlock(data, attempt);
  return { block, phase, confirm, stop, recheck: refetch, canOpenGames: canScore };
};
