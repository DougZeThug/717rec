import { useMemo } from 'react';

import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import {
  type TeamCareerData,
  useAllTeamsCareerPowerScores,
} from '@/hooks/useAllTeamsCareerPowerScores';
import { findOldScores } from '@/utils/career/careerCheck';
import type { RecordBookSource } from '@/utils/history/recordBook';

const holdOldScores = (teams: TeamCareerData[], source: RecordBookSource): TeamCareerData[] => {
  const isOld = findOldScores(source);
  return teams.map((team) => ({
    ...team,
    seasonData: team.seasonData.map((season) =>
      isOld(team.teamId, season.seasonId, season.powerScore)
        ? { ...season, powerScore: null, isInReview: true }
        : season
    ),
  }));
};

/**
 * Every team's Power Score by season, without the scores that a later correction made old.
 * The results come after the chart, from the read that the career table shares
 * (useCheckedCareerTable). Until they arrive the stored scores stand.
 */
export const useCheckedCareerChart = (enabled: boolean) => {
  const chart = useAllTeamsCareerPowerScores({ enabled });
  const { data: source } = useRecordBookSource(enabled && Boolean(chart.data));
  const data = useMemo(
    () => (chart.data && source ? holdOldScores(chart.data, source) : chart.data),
    [chart.data, source]
  );
  return { ...chart, data };
};
