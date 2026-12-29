import { supabase } from '@/integrations/supabase/client';
import { handleDatabaseError } from '@/utils/errorHandler';
import type { NightMatch } from '@/utils/history/nightResults';
import { getLeagueTimeUtc } from '@/utils/timezone';
import { assertValidUuid } from '@/utils/validation';

/**
 * The finished regular-season matches of one league night ('yyyy-MM-dd') in a
 * past season, first match first. The night runs from midnight to midnight in
 * league time: an 8 PM match has the next day's date in the database. A playoff
 * match has no played date, so a playoff night comes back empty.
 *
 * @throws {DatabaseError} When the read fails
 */
export const fetchSeasonNight = async (
  seasonId: string,
  nightKey: string
): Promise<NightMatch[]> => {
  assertValidUuid(seasonId, 'seasonId');
  const [year, month, day] = nightKey.split('-').map(Number);

  const { data, error } = await supabase
    .from('matches_archive')
    .select('id, date, team1_id, team2_id, winner_id, team1_game_wins, team2_game_wins')
    .eq('season_id', seasonId)
    .eq('iscompleted', true)
    .gte('date', getLeagueTimeUtc(year, month, day).toISOString())
    .lt('date', getLeagueTimeUtc(year, month, day + 1).toISOString())
    .order('date', { ascending: true })
    .order('id', { ascending: true });

  if (error) handleDatabaseError(error, 'Failed to fetch the results of this night');
  return data ?? [];
};
