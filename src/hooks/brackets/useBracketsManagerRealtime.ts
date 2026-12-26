import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { scheduleBracketRefresh } from '@/hooks/brackets/bracketRealtimeCoalescer';
import { subscribeWithRetry } from '@/hooks/realtime/subscribeWithRetry';
import { useToast } from '@/hooks/useToast';
import { supabase } from '@/integrations/supabase/client';
import { fetchStageIdByTournament } from '@/services/brackets/read/BracketStageService';
import { bracketLog, errorLog } from '@/utils/logger';
import { uniqueChannelName } from '@/utils/realtimeChannelName';

/**
 * Realtime hook for brackets-manager brackets.
 * Subscribes to the 'match' table (used by brackets-manager SQL storage)
 * instead of the legacy 'playoff_matches' table.
 *
 * If stageId is not provided, will attempt to fetch it from the database.
 */
export function useBracketsManagerRealtime(
  bracketId: string | null,
  providedStageId?: number | null
) {
  const [realtimeEnabled, setRealtimeEnabled] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [fetchedStageId, setFetchedStageId] = useState<number | null>(null);
  // A stage id from the caller wins; otherwise use the one fetched below.
  const stageId = providedStageId ?? fetchedStageId;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Use refs to prevent subscription recreation when toast/queryClient change
  const toastRef = useRef(toast);
  const queryClientRef = useRef(queryClient);

  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  useEffect(() => {
    queryClientRef.current = queryClient;
  }, [queryClient]);

  // Fetch stageId if not provided
  useEffect(() => {
    if (providedStageId) return;

    if (!bracketId) return;

    const fetchStageId = async () => {
      bracketLog('useBracketsManagerRealtime: Fetching stageId for bracket', { bracketId });

      try {
        const foundStageId = await fetchStageIdByTournament(bracketId);

        if (foundStageId !== null) {
          bracketLog('useBracketsManagerRealtime: Found stageId', {
            bracketId,
            stageId: foundStageId,
          });
          setFetchedStageId(foundStageId);
        }
      } catch (error) {
        errorLog('Failed to fetch stageId for realtime subscription', { bracketId, error });
      }
    };

    fetchStageId();
  }, [bracketId, providedStageId]);

  useEffect(() => {
    if (!bracketId || !stageId) {
      bracketLog('useBracketsManagerRealtime: Waiting for bracketId and stageId', {
        bracketId,
        stageId,
      });
      return undefined;
    }

    bracketLog('Setting up realtime subscription for match table', { bracketId, stageId });

    const { dispose } = subscribeWithRetry({
      label: `useBracketsManagerRealtime(${bracketId},${stageId})`,
      build: () =>
        supabase.channel(uniqueChannelName(`bracket-matches-${bracketId}-${stageId}`)).on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'match',
            filter: `stage_id=eq.${stageId}`,
          },
          (payload) => {
            bracketLog('Match table updated via realtime:', payload);
            setLastUpdate(new Date());

            // One admin save writes several match rows (score, propagation,
            // archival) — coalesce the burst into a single refresh and at
            // most one notification per logical save, shared across all hook
            // instances watching this bracket.
            scheduleBracketRefresh(`${bracketId}:${stageId}`, {
              invalidate: () => {
                queryClientRef.current.invalidateQueries({ queryKey: ['bracket-data', bracketId] });
                queryClientRef.current.invalidateQueries({ queryKey: ['bracket-info', bracketId] });
                queryClientRef.current.refetchQueries({ queryKey: ['bracket-data', bracketId] });
              },
              notify: () => {
                toastRef.current({
                  title: 'Bracket updated',
                  description: 'Match scores have been updated.',
                  duration: 3000,
                });
              },
            });
          }
        ),
      onStatus: (status) => {
        bracketLog('Realtime subscription status:', { status, bracketId, stageId });
        if (status === 'SUBSCRIBED') {
          setRealtimeEnabled(true);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeEnabled(false);
        }
      },
      onReconnect: () => {
        // Refetch on every connection, the first one too. A score saved while
        // the channel was down, or while this bracket was closed, sent no event
        // here, so the cached bracket can be old.
        queryClientRef.current.invalidateQueries({ queryKey: ['bracket-data', bracketId] });
        queryClientRef.current.invalidateQueries({ queryKey: ['bracket-info', bracketId] });
      },
    });

    return () => {
      bracketLog('Cleaning up match table realtime subscription');
      dispose();
      setRealtimeEnabled(false);
    };
  }, [bracketId, stageId]); // Only depend on bracketId and stageId - toast/queryClient accessed via refs

  return { realtimeEnabled, lastUpdate, stageId };
}
