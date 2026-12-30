import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchSeasonResults } from '@/services/history/RecordBookService';
import {
  fetchAllTeamSeasonResults,
  fetchTeamSeasonResults,
} from '@/services/teamSeasonStats/fetchTeamSeasonResults';
import type { LeagueSeasonResult } from '@/types/teamAdvancedStats';
import { decideFrom } from '@/utils/history/verifiedTotals';
import { lastSeasonByTeam } from '@/utils/teamDetailsUtils/lastSeason';

/**
 * A team's stored result per season, newest first (the team page's last-season
 * cards). One small read per team; idle without an id or when not enabled.
 */
export const useTeamSeasonResults = (teamId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: ['team-season-results', teamId],
    queryFn: () => fetchTeamSeasonResults(teamId as string),
    enabled: enabled && Boolean(teamId),
  });

/**
 * Each team's last season, by team id (the Teams page cards), picked as the
 * team page picks it. One read for the whole league; enable it only when a
 * listed team has no result this season. A team with no entry has none.
 */
export const useLastSeasonByTeam = (enabled: boolean) =>
  useQuery({
    queryKey: ['team-season-results', 'all'],
    queryFn: () => fetchAllTeamSeasonResults(),
    select: lastSeasonByTeam,
    enabled,
  });

/**
 * Of the teams that show their last season, the ones whose stored record their results
 * deny, by team id: the record counted again, or null when the results do not give the
 * right one. The same decision as the team page, History and Insights (decideTotals),
 * from one read of those seasons. Only these teams are asked for: teams that left the
 * league would add seasons from years ago. Empty until the read answers, and when it fails: the stored
 * records stand then, as on the other pages.
 */
export const useLastSeasonCorrections = (
  byTeam: ReadonlyMap<string, LeagueSeasonResult> | undefined,
  shown: readonly { id: string }[]
): ReadonlyMap<string, { wins: number; losses: number } | null> => {
  const closed = useMemo(
    () =>
      shown.flatMap(({ id }) => {
        const season = byTeam?.get(id);
        return season?.isOver ? [season] : [];
      }),
    [byTeam, shown]
  );
  const seasonIds = [...new Set(closed.map((season) => season.seasonId))].sort();
  const results = useQuery({
    // Under the root of the stored seasons, so a saved score marks it stale too. The stored
    // records are part of the key: when the league corrects one, older results that still
    // deny it are not used, also when the new read fails.
    queryKey: ['team-season-results', 'all', 'results', closed],
    queryFn: () => fetchSeasonResults(seasonIds),
    enabled: seasonIds.length > 0,
  });
  return useMemo(() => {
    if (!results.data) return new Map();
    const decide = decideFrom(results.data);
    return new Map(
      closed.flatMap((season) => {
        const { isStale, record } = decide(season);
        return isStale ? [[season.teamId, record] as const] : [];
      })
    );
  }, [closed, results.data]);
};
