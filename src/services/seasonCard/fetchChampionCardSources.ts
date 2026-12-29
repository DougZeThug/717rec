import { supabase } from '@/integrations/supabase/client';
import type { SeasonCardSource } from '@/types/seasonCard';
import { handleDatabaseError } from '@/utils/errorHandler';
import { assertValidUuid } from '@/utils/validation';

import {
  fetchBrackets,
  fetchField,
  MATCH_COLUMNS,
  PLAYOFF_COLUMNS,
  STAT_COLUMNS,
  toCardMatches,
  toCardSeasons,
} from './cardRows';

/**
 * What the season cards of one season's champions are worked out from, by team
 * id, in one round of reads for all of them. It holds that season's matches
 * only, and no recaps: enough to say how each title was won, and no more.
 *
 * @throws {DatabaseError} When a read fails: half a season would tell a false story
 */
export const fetchChampionCardSources = async (
  seasonId: string,
  teamIds: readonly string[]
): Promise<Record<string, SeasonCardSource>> => {
  if (teamIds.length === 0) return {};
  for (const id of [seasonId, ...teamIds]) assertValidUuid(id, 'id');
  const list = `(${teamIds.join(',')})`;
  const isChampion = `team1_id.in.${list},team2_id.in.${list}`;

  const [stats, current, archived, playoffs, field] = await Promise.all([
    supabase
      .from('team_season_stats')
      .select(STAT_COLUMNS)
      .in('team_id', [...teamIds]),
    supabase
      .from('matches')
      .select(MATCH_COLUMNS)
      .eq('season_id', seasonId)
      .or(isChampion)
      .eq('iscompleted', true),
    supabase
      .from('matches_archive')
      .select(MATCH_COLUMNS)
      .eq('season_id', seasonId)
      .or(isChampion)
      .eq('iscompleted', true),
    supabase
      .from('playoff_matches')
      .select(PLAYOFF_COLUMNS)
      .or(isChampion)
      .not('winner_id', 'is', null),
    fetchField(seasonId),
  ]);
  for (const { error } of [stats, current, archived, playoffs]) {
    if (error) handleDatabaseError(error, 'Failed to fetch how the titles were won');
  }

  const played = (playoffs.data ?? []).filter((row) => row.brackets?.season_id === seasonId);
  const regular = [...(archived.data ?? []), ...(current.data ?? [])];
  const brackets = await fetchBrackets(played);
  return Object.fromEntries(
    teamIds.map((teamId): [string, SeasonCardSource] => {
      const isIn = (row: { team1_id: string | null; team2_id: string | null }) =>
        row.team1_id === teamId || row.team2_id === teamId;
      const seasons = toCardSeasons((stats.data ?? []).filter((row) => row.team_id === teamId));
      return [
        teamId,
        {
          ...field,
          seasons,
          season: seasons.find((season) => season.id === seasonId) ?? null,
          matches: toCardMatches(teamId, {
            regular: regular.filter(isIn),
            playoffs: played.filter(isIn),
          }),
          brackets,
          editions: [],
        },
      ];
    })
  );
};
