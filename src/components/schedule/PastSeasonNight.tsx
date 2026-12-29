import { format } from 'date-fns';
import { CalendarDays } from 'lucide-react';
import React from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { useSeasonNight } from '@/hooks/history/useSeasonNight';
import { useHistoricalSeasons } from '@/hooks/useSeasons';
import { historySeasonHref } from '@/utils/historyLinks';
import { leagueDayDate } from '@/utils/leagueNight';

interface PastSeasonNightProps {
  /** The night on screen, 'yyyy-MM-dd'. */
  nightKey: string;
  title: string;
  description: string;
  onViewTimeslots: () => void;
}

/**
 * Upcoming or Completed on a night of a past season. Its results are on the
 * History page, so the main button goes to that season there and takes the
 * night along. It names the night when that night has results, else the season.
 * Only the way to the timeslots shows with no season found, with
 * one whose playoffs still run, or while the seasons load.
 */
export const PastSeasonNight: React.FC<PastSeasonNightProps> = ({
  nightKey,
  title,
  description,
  onViewTimeslots,
}) => {
  const { data: seasons } = useHistoricalSeasons();
  // Newest first, as the service reads them. The end date is no help: a season
  // can end before its playoffs do.
  const nightSeason = seasons?.find(({ start_date }) => start_date <= nightKey);
  // A season still being played has no recap yet. Never offer an older one.
  const isOver = !nightSeason?.is_active && !nightSeason?.playoffs_active;
  const season = isOver ? nightSeason : undefined;

  const { data: results } = useSeasonNight(season?.id, nightKey);
  const target = results?.length
    ? `${format(leagueDayDate(nightKey), 'MMMM d')} results`
    : `${season?.name} recap`;

  return (
    <EmptyState
      icon={CalendarDays}
      title={title}
      description={description}
      actions={[
        ...(season
          ? [{ label: `View ${target}`, href: historySeasonHref(season.id, nightKey) }]
          : []),
        {
          label: 'View Timeslots',
          onClick: onViewTimeslots,
          variant: season ? 'outline' : 'default',
          icon: CalendarDays,
        },
      ]}
    />
  );
};
