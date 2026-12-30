import React from 'react';

import type { PlayoffRecord } from '@/utils/career/playoffPlace';
import { titleUnderReview } from '@/utils/history/champions';
import {
  checkSeasonRows,
  type OldFigures,
  pickSeasonLeaders,
} from '@/utils/history/checkedSeasonRows';
import type { RecordBookSource } from '@/utils/history/recordBook';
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
  /** Only on a checked row whose stored figures are older than its results. */
  old_figures?: OldFigures;
  team_name: string;
  team_logo_url: string | null;
  team_image_url: string | null;
}

/** The row as History prints it: a place that the results deny is "under review". */
const withoutDeniedPlace = <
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

/**
 * What one season's card shows. `stored` is what the league saved; the editor
 * alone works on that. `results` are the league's results, once they are read:
 * a finished season's rows are then checked against them.
 */
export const useSeasonAccordionViewModel = (
  season: Season,
  stored?: SeasonData[],
  results?: RecordBookSource
) => {
  // A running season's numbers still move, so nobody has "led" it yet.
  const isFinished = !season.is_active && !season.playoffs_active;
  const seasonData = React.useMemo(
    () => (stored && results && isFinished ? checkSeasonRows(stored, results) : stored),
    [stored, results, isFinished]
  );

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
    .map((team) => titleUnderReview(team.team_id, team.division_name));

  const teamCount = visibleTeams.length;
  const totalMatches =
    seasonData?.reduce((sum, t) => sum + (t.match_wins || 0) + (t.match_losses || 0), 0) || 0;
  const matchCount = Math.floor(totalMatches / 2);

  const highlights = React.useMemo(() => {
    // Of the teams on the page alone: a hidden team leads nothing here.
    if (visibleTeams.length === 0) return null;
    const { leader, ...leaders } = pickSeasonLeaders(visibleTeams);
    return { ...leaders, leader: isFinished ? leader : null };
  }, [visibleTeams, isFinished]);

  // The season's own start and end days ("APR 24 – JUN 5, 2025"), not months.
  const formatDateRange = () => formatSeasonDates(season.start_date, season.end_date);

  return {
    /** The teams the page may name, with the figures that the results hold. */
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
