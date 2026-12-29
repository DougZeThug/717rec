import { useHistoricalSeasons } from '@/hooks/useSeasons';
import {
  divisionLabel,
  isFinishedSeason,
  pickChampions,
  underReviewLabel,
} from '@/utils/history/champions';
import { leagueTodayKey } from '@/utils/leagueNight';

import { useSeasonData } from './useSeasonData';

/** One season's team rows, in the shape the shared champions rules read. */
const useSeasonRows = (seasonId: string | undefined) => {
  const { data, isLoading } = useSeasonData(seasonId ?? '', seasonId !== undefined);
  const rows = data?.map((row) => ({
    teamId: row.team_id,
    teamName: row.team_name,
    // The name the season read gives a team whose row is gone: no page to link to.
    hasPage: row.team_name !== 'Unknown Team',
    logoUrl: row.team_logo_url || row.team_image_url || null,
    divisionName: row.division_name,
    // A title that the results deny is nobody's until the record is corrected.
    champion: row.champion && !row.denied_place_record,
    isUnderReview: row.champion && Boolean(row.denied_place_record),
  }));
  return { rows, isLoading };
};

/**
 * Last season's champions, worked out by the same rules as the offseason
 * edition on Insights, from two light reads (last season and the one before).
 */
export const useLastChampions = () => {
  const seasons = useHistoricalSeasons();
  const today = leagueTodayKey();
  // Newest first, as the read returns them.
  const [last, previous] = (seasons.data ?? []).filter((season) =>
    isFinishedSeason(
      {
        isActive: season.is_active === true,
        playoffsActive: season.playoffs_active === true,
        startDate: season.start_date,
      },
      today
    )
  );
  const now = useSeasonRows(last?.id);
  const before = useSeasonRows(previous?.id);
  // Without the season before, "did it again" cannot be known: say nothing.
  const isReady = now.rows !== undefined && (!previous || before.rows !== undefined);
  return {
    seasonId: last?.id,
    seasonName: last?.name ?? '',
    champions: isReady ? pickChampions(now.rows ?? [], before.rows ?? []) : [],
    /** "Competitive result under review", for each title that the results deny. */
    underReview: (now.rows ?? [])
      .filter((row) => row.isUnderReview)
      .map((row) => underReviewLabel(divisionLabel(row.divisionName))),
    isLoading: seasons.isLoading || now.isLoading || before.isLoading,
  };
};
