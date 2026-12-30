import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { fetchSeasonCardSource } from '@/services/seasonCard/fetchSeasonCardSource';
import { isHiddenDivisionName } from '@/utils/divisions/realDivisionOverrides';
import {
  buildSeasonCard,
  type CardTeam,
  type SeasonCardResult,
} from '@/utils/seasonCard/buildSeasonCard';

import { readLastCard, seasonCardKey } from './seasonCardCache';
import { useTeamsQuery } from './useTeamsQuery';

/** A recap the league took back must leave the card too, also on an open page. */
export const CARD_REFRESH_MS = 1000 * 60 * 5;

/** Every team as a card names it today, Hidden ones too: they are not listed. */
export const useCardTeams = () => {
  const { data, error, isPaused, refetch } = useTeamsQuery({ includeHidden: true });
  const today = useMemo<CardTeam[] | undefined>(
    () =>
      data?.map(({ id, name, divisionName, imageUrl, logoUrl }) => ({
        id,
        name,
        logoUrl: imageUrl || logoUrl || null,
        isListed: !isHiddenDivisionName(divisionName),
      })),
    [data]
  );
  return { data: today, error, isPaused, refetch };
};

/**
 * One team's season card. `season` is a season id, or 'last' for the newest
 * finished season.
 */
export const useSeasonCard = (teamId: string, season: string) => {
  const teams = useCardTeams();
  const client = useQueryClient();
  const source = useQuery({
    queryKey: seasonCardKey(teamId, season),
    queryFn: () => fetchSeasonCardSource(teamId, season),
    refetchInterval: CARD_REFRESH_MS,
    // A choice on the 'last' card puts that season's id in the address. It is
    // the same season, already read: no blank card while it is read again.
    initialData: () => readLastCard(client, teamId, season)?.data,
    initialDataUpdatedAt: () => readLastCard(client, teamId, season)?.dataUpdatedAt,
  });

  const result = useMemo<SeasonCardResult | null>(() => {
    if (!source.data || !teams.data) return null;
    return buildSeasonCard(source.data, teamId, teams.data);
  }, [source.data, teams.data, teamId]);

  return {
    result,
    /** No signal: there is no answer to wait for now. */
    isPaused: source.isPaused || teams.isPaused,
    error: result ? null : (source.error ?? teams.error),
    refetch: () => Promise.all([source.refetch(), teams.refetch()]),
  };
};
