import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/auth-context';
import {
  reportRequestId,
  settleReportRequestId,
  showScoreReportProblem,
  showScoreReportSent,
  startScoreReport,
} from '@/hooks/scoreReportStatus';
import { scoreSubmissionKeys } from '@/hooks/scoreSubmissionKeys';
import { fetchPendingScoresMatches } from '@/services/matches/MatchReadService';
import { createScoreSubmission } from '@/services/matches/MatchWriteService';
import { DatabaseError } from '@/types/errors';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { errorLog } from '@/utils/logger';

export interface PendingMatch {
  id: string;
  team1_id: string;
  team2_id: string;
  team1_name: string;
  team2_name: string;
  team1_logo: string | null;
  team2_logo: string | null;
  date: string;
  location?: string;
}

export interface ScoreSubmission {
  submitter_name: string;
  submitter_team?: string;
  message: string;
}

const NO_PENDING_MATCHES: PendingMatch[] = [];

export function usePendingScoresMatches() {
  const queryClient = useQueryClient();
  const readerId = useAuth().user?.id;

  const { data, isLoading, isError, refetch } = useQuery<PendingMatch[]>({
    queryKey: ['matches', 'pending-scores'],
    // No failure toast (no `meta.errorToast`). A failed first load already
    // shows "Pending scores could not load" with Try again in the card's place
    // on Home (PendingScoresSection), so a red toast said the same thing twice.
    // A refresh that fails after a good load keeps the list, like the other
    // Home sections.
    queryFn: async () => {
      const data = await fetchPendingScoresMatches();

      return data.map((match) => ({
        id: match.id || '',
        team1_id: match.team1_id || '',
        team2_id: match.team2_id || '',
        team1_name: match.team1_name || '',
        team2_name: match.team2_name || '',
        team1_logo: match.team1_logo,
        team2_logo: match.team2_logo,
        date: match.date || '',
        location: match.location || '',
      }));
    },
    staleTime: 0, // Always fresh - instant updates
  });
  const matches = data ?? NO_PENDING_MATCHES;

  const submitMutation = useMutation({
    // Never held back by the app for a later signal: the form waits by itself
    // and checks the match again first (useReportGate).
    networkMode: 'always',
    mutationFn: async ({
      matchId,
      submission,
      requestId,
    }: {
      matchId: string;
      submission: ScoreSubmission;
      requestId: string;
      /** Who tapped Submit. Another reader may be signed in when the answer comes. */
      readerId: string | undefined;
    }) => {
      await createScoreSubmission({
        request_id: requestId,
        match_id: matchId,
        submitter_name: submission.submitter_name,
        submitter_team: submission.submitter_team || null,
        message: submission.message,
      });
      return true;
    },
    // Each tap is one attempt. Only the newest attempt for a match may raise
    // a warning, and an answer replaces that match's earlier warning, so the
    // reader never sees "Score sent" next to an old "couldn’t confirm".
    onMutate: ({ matchId }) => ({ seq: startScoreReport(matchId) }),
    onSuccess: (_data, { matchId, requestId, readerId: senderId }, { seq }) => {
      // Any failure keeps the id, so the next tap sends it again.
      settleReportRequestId(matchId, requestId);
      showScoreReportSent(
        matchId,
        seq,
        {
          title: 'Score sent',
          description: 'Your score report has been submitted for admin review.',
        },
        senderId
      );
      // Optionally invalidate queries if needed
      queryClient.invalidateQueries({ queryKey: ['matches', 'pending-scores'] });
      queryClient.invalidateQueries({ queryKey: scoreSubmissionKeys.own }).catch(() => undefined);
    },
    onError: (error, { matchId }, onMutateResult) => {
      errorLog('Error submitting score:', error);
      // onMutate cannot fail, so the attempt always has a number. If it ever
      // had none, count it as the newest rather than hide its message.
      const seq = onMutateResult?.seq ?? startScoreReport(matchId);
      // No readable answer came back (the connection dropped, or the reply was
      // lost). The report may have been saved, so do not say it failed. The next
      // tap sends the same request id, and the server keeps one copy of the
      // same report with the same id, reviewed or not (submit-score-report:
      // deriveReportId), so sending it again is safe. A refusal the server
      // explained keeps its own words.
      if (error instanceof DatabaseError) {
        showScoreReportProblem(matchId, seq, {
          title: 'We couldn’t confirm your report arrived',
          description:
            'Check your connection and tap Submit Report again. Sending the same report twice keeps one copy.',
          variant: 'destructive',
        });
        return;
      }
      showScoreReportProblem(matchId, seq, {
        title: "Couldn't submit score",
        description: getUIErrorMessage(error, 'Failed to submit score'),
        variant: 'destructive',
      });
    },
  });

  /**
   * Whether the report was accepted. False, never a rejection: the modal decides
   * whether to close on the answer, and mutateAsync rejects on failure, so
   * without this catch the false branch was unreachable and the rejection
   * escaped react-hook-form's submit handler as an unhandled promise rejection.
   *
   * No toast here — the mutation's onError already raises it.
   */
  const submitScore = async (matchId: string, submission: ScoreSubmission): Promise<boolean> => {
    try {
      const requestId = reportRequestId(matchId);
      await submitMutation.mutateAsync({ matchId, submission, requestId, readerId });
      return true;
    } catch {
      return false;
    }
  };

  return {
    matches,
    isLoading,
    // The first load failed, so there is no list to show. A refresh that fails
    // after a good load keeps the list and is not this.
    failedToLoad: isError && data === undefined,
    // No readable answer to the last report: it may have arrived.
    isUnconfirmed: submitMutation.error instanceof DatabaseError,
    submitScore,
    refetch,
  };
}
