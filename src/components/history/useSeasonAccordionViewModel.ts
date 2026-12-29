import React from 'react';

import type { PlayoffRecord } from '@/utils/career/playoffPlace';
import { divisionLabel, underReviewLabel } from '@/utils/history/champions';
import { formatSeasonDates } from '@/utils/history/seasonDates';
import { getHistoryDivisionDisplayName } from '@/utils/historyDivisionUtils';

interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  playoffs_active?: boolean | null;
}

export interface SeasonData {
  team_id: string;
  season_id: string;
  match_wins: number;
  match_losses: number;
  game_wins: number;
  game_losses: number;
  sos: number | null;
  power_score: number | null;
  champion: boolean;
  runner_up: boolean;
  division_name: string | null;
  playoff_rank: number | null;
  /** Playoff wins and losses of a team with no stored place in a closed season; else null. */
  unplaced_playoff_record?: PlayoffRecord | null;
  /**
   * Playoff wins and losses of a team whose stored place its own results deny;
   * else null. The stored place is still in the row, for the editor alone.
   */
  denied_place_record?: PlayoffRecord | null;
  team_name: string;
  team_logo_url: string | null;
  team_image_url: string | null;
}

/** The row as History prints it: a place that the results deny is "under review". */
export const withoutDeniedPlace = <
  T extends Pick<
    SeasonData,
    'champion' | 'runner_up' | 'playoff_rank' | 'unplaced_playoff_record' | 'denied_place_record'
  >,
>(
  row: T
): T =>
  row.denied_place_record
    ? {
        ...row,
        champion: false,
        runner_up: false,
        playoff_rank: null,
        unplaced_playoff_record: row.denied_place_record,
      }
    : row;

/** The team alone at the top of match wins, game wins and Power Score, or null. */
const findSoleLeader = (teams: SeasonData[]) =>
  teams.find((team) =>
    teams.every(
      (other) =>
        (team.power_score ?? 0) > (other === team ? 0 : (other.power_score ?? 0)) &&
        (other === team || (team.match_wins > other.match_wins && team.game_wins > other.game_wins))
    )
  ) ?? null;

export const useSeasonAccordionViewModel = (season: Season, seasonData?: SeasonData[]) => {
  const visibleTeams = React.useMemo(
    () =>
      seasonData
        ?.filter((team) => {
          const displayDivision = getHistoryDivisionDisplayName(team.division_name);
          return !displayDivision.toLowerCase().startsWith('hidden');
        })
        .map(withoutDeniedPlace) ?? [],
    [seasonData]
  );

  const divisionData = React.useMemo(() => {
    return visibleTeams.reduce(
      (acc, team) => {
        const displayDivision = getHistoryDivisionDisplayName(team.division_name);
        if (!acc[displayDivision]) {
          acc[displayDivision] = [];
        }
        acc[displayDivision].push(team);
        return acc;
      },
      {} as Record<string, SeasonData[]>
    );
  }, [visibleTeams]);

  const championTeams =
    seasonData?.filter((team) => team.champion && !team.denied_place_record) || [];
  const titlesUnderReview = (seasonData ?? [])
    .filter((team) => team.champion && team.denied_place_record)
    .map((team) => underReviewLabel(divisionLabel(team.division_name)));

  const teamCount = visibleTeams.length;
  const totalMatches =
    seasonData?.reduce((sum, t) => sum + (t.match_wins || 0) + (t.match_losses || 0), 0) || 0;
  const matchCount = Math.floor(totalMatches / 2);

  // A running season's numbers still move, so nobody has "led" it yet.
  const isFinished = !season.is_active && !season.playoffs_active;

  const highlights = React.useMemo(() => {
    if (!seasonData || seasonData.length === 0) return null;
    const mostWins = seasonData.reduce(
      (max, team) => (team.match_wins > max.match_wins ? team : max),
      seasonData[0]
    );
    const highestPS = seasonData.reduce(
      (max, team) => ((team.power_score || 0) > (max.power_score || 0) ? team : max),
      seasonData[0]
    );
    const mostGameWins = seasonData.reduce(
      (max, team) => (team.game_wins > max.game_wins ? team : max),
      seasonData[0]
    );
    const leader = isFinished ? findSoleLeader(seasonData) : null;
    return { mostWins, highestPS, mostGameWins, leader };
  }, [seasonData, isFinished]);

  // The season's own start and end days ("APR 24 – JUN 5, 2025"), not months.
  const formatDateRange = () => formatSeasonDates(season.start_date, season.end_date);

  return {
    visibleTeams,
    divisionData,
    teamCount,
    matchCount,
    championTeams,
    titlesUnderReview,
    highlights,
    formatDateRange,
  };
};
