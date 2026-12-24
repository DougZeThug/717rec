import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { fetchOwnPendingReportMatchIds } from '@/services/matches/MatchReadService';

import { useSentReportIds } from './scoreReportStatus';
import { scoreSubmissionKeys } from './scoreSubmissionKeys';

/**
 * The matches with a report of this reader that no admin has reviewed yet:
 * those they sent from this page, and, for a signed-in reader, those the league still
 * holds as pending. The second read makes the mark survive a reload. A visitor
 * sends no request.
 *
 * A failed read only means no mark, so it shows no message, and
 * `silentFailure` keeps it out of Home's outage notice (useHomeLoadFailures).
 */
export const useReportsInReview = (): ReadonlySet<string> => {
  const userId = useAuth().user?.id;
  const sentIds = useSentReportIds(userId);
  const { data: pendingIds } = useQuery({
    queryKey: [...scoreSubmissionKeys.own, userId],
    queryFn: () => fetchOwnPendingReportMatchIds(userId ?? ''),
    enabled: Boolean(userId),
    meta: { silentFailure: true },
  });

  return useMemo(() => new Set([...sentIds, ...(pendingIds ?? [])]), [sentIds, pendingIds]);
};
