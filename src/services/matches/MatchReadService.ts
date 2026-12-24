/**
 * Barrel file for match read operations.
 * Re-exports from focused sub-services for backwards compatibility.
 *
 * Sub-services:
 * - MatchQueryService: core match fetching queries
 * - MatchTeamLookupService: team data lookups
 * - MatchHistoryService: scheduling history & opponent analysis
 * - MatchScheduleAdminService: schedule & admin views
 */

export {
  countTeamMatchesInSeason,
  fetchActiveSeasonIdStrict,
  fetchMatchPairsInSeason,
  fetchSeasonOpponentHistory,
} from './MatchHistoryService';
export type { ScoreSubmissionWithMatch } from './MatchQueryService';
export {
  fetchMatchTeamIds,
  fetchMatchTimeslots,
  fetchOwnPendingReportMatchIds,
  fetchPendingMatches,
  fetchPendingScoresMatches,
  fetchScoreSubmissions,
} from './MatchQueryService';
export { fetchMatchesForAdmin, fetchScheduleMatches } from './MatchScheduleAdminService';
export { fetchTeamMatchesData, fetchTeamsMap } from './MatchTeamLookupService';
