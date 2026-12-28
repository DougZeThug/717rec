import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchSeasonCardSource } from '@/services/seasonCard/fetchSeasonCardSource';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import { buildSeasonCard, type SeasonCardResult } from '@/utils/seasonCard/buildSeasonCard';

import { useTeamsQuery } from './useTeamsQuery';

/** A recap the league took back must leave the card too, also on an open page. */
const REFRESH_MS = 1000 * 60 * 5;

/**
 * One team's season card. `season` is a season id, or 'last' for the newest
 * finished season.
 */
export const useSeasonCard = (teamId: string, season: string) => {
  const teams = useTeamsQuery({ includeHidden: true });
  const source = useQuery({
    // Under the root of the team's stored seasons: a saved score marks it stale.
    queryKey: ['team-season-results', teamId, 'card', season],
    queryFn: () => fetchSeasonCardSource(teamId, season),
    refetchInterval: REFRESH_MS,
  });

  const result = useMemo<SeasonCardResult | null>(() => {
    if (!source.data || !teams.data) return null;
    const today = teams.data.map(({ id, name, divisionName, imageUrl, logoUrl }) => ({
      id,
      name,
      logoUrl: imageUrl || logoUrl || null,
      isListed: !isHiddenDivisionName(divisionName),
    }));
    return buildSeasonCard(source.data, teamId, today);
  }, [source.data, teams.data, teamId]);

  return {
    result,
    error: result ? null : (source.error ?? teams.error),
    refetch: () => Promise.all([source.refetch(), teams.refetch()]),
  };
};
