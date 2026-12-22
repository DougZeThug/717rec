import { supabase } from '@/integrations/supabase/client';
import { fetchDivisionWeightsByName } from '@/services/divisionWeightsCache';
import { fetchAllPages } from '@/services/shared/pagination';
import { MatchData, PlayoffMatchData } from '@/utils/career/types';

import {
  activeSeasonIdFrom,
  assembleCareerData,
  buildTeamDivisionWeights,
  BulkTeamCareerData,
  groupMatchesByTeam,
  groupSeasonStats,
  primeBracketCache,
  readActiveSeason,
  readPlayoffMatchesWithBrackets,
  readSeasonStats,
} from './CareerBulkFetchService';

/**
 * The career reads the Standings career TABLE needs, and no more.
 *
 * The table shows Power Score, W-L, Win %, games, GW %, playoff W-L, titles,
 * runner-ups and SOS. fetchAllTeamsCareerData also reads every archived match,
 * the archived divisions and the real division of dropped-out teams; those feed
 * only sweep rate, clutch rate and division records (report cards and
 * percentiles on other pages). This leaves them out: no matches_archive, no
 * team_details_archive, no fetchRealDivisionOverrides, and no opponent division
 * on each match. archivedMatches stays null and teamDivisionMap stays empty, so
 * this data must not be used for sweep, clutch or division records.
 *
 * Every other read is the same, with the same columns, so the table's numbers
 * are the same (careerTablePath.test.ts compares the two paths).
 *
 * None of these reads needs the team ids, so they all start at once, before the
 * team list arrives: team_season_stats and teams → divisions read every team
 * (the rows of other teams are dropped below). `teamIds` is awaited beside them.
 */
export const fetchCareerTableData = async (
  teamIds: PromiseLike<readonly string[]>
): Promise<Map<string, BulkTeamCareerData>> => {
  const bracketsPrimed = primeBracketCache();

  const [
    ids,
    allTeamDivisions,
    allSeasonStats,
    allMatches,
    { playoffMatches: allPlayoffMatches, bracketLookups },
    activeSeasonResult,
  ] = await Promise.all([
    teamIds,
    // Every team's current division weight. Ordered by id for paging.
    fetchAllPages(
      (from, to) =>
        supabase
          .from('teams')
          .select('id, divisions(division_weight)')
          .order('id', { ascending: true })
          .range(from, to),
      'Failed to fetch bulk team divisions'
    ),
    readSeasonStats(null),
    // All completed matches, no season filter (same rows as the full read),
    // without the opponent divisions only division records use.
    fetchAllPages(
      (from, to) =>
        supabase
          .from('matches')
          .select(
            'winner_id, loser_id, team1_game_wins, team2_game_wins, team1_id, team2_id, season_id'
          )
          .eq('iscompleted', true)
          .order('id', { ascending: true })
          .range(from, to),
      'Failed to fetch bulk matches'
    ),
    readPlayoffMatchesWithBrackets(bracketsPrimed),
    readActiveSeason(),
    // Started now so the career Power Score does not wait for it (see
    // fetchAllTeamsCareerData). A failure here is ignored: the real read asks again.
    fetchDivisionWeightsByName().catch(() => undefined),
  ]);

  if (ids.length === 0) return new Map();
  const teamIdSet = new Set(ids);

  return assembleCareerData({
    teamIds: ids,
    seasonStatsByTeam: groupSeasonStats(allSeasonStats, teamIdSet),
    currentMatchesByTeam: groupMatchesByTeam(allMatches as MatchData[], teamIdSet),
    archivedMatchesByTeam: new Map(),
    playoffMatchesByTeam: groupMatchesByTeam(allPlayoffMatches as PlayoffMatchData[], teamIdSet),
    teamDivisionWeights: buildTeamDivisionWeights(allTeamDivisions),
    teamDivisionMap: new Map(),
    bracketLookups,
    currentSeasonId: activeSeasonIdFrom(activeSeasonResult),
  });
};
