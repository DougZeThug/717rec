import { CalendarDays } from 'lucide-react';
import React from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { useHistoricalSeasons } from '@/hooks/useSeasons';
import { historySeasonHref } from '@/utils/historyLinks';

interface PastSeasonNightProps {
  /** The night on screen, 'yyyy-MM-dd'. */
  nightKey: string;
  title: string;
  description: string;
  onViewTimeslots: () => void;
}

/**
 * Upcoming or Completed on a night of a past season. Its results are on the
 * History page, so the main button goes to that season there. With no season
 * found (or while it loads), only the way to the timeslots shows.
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
  const season = seasons?.find(
    ({ is_active, playoffs_active, start_date }) =>
      !is_active && !playoffs_active && start_date <= nightKey
  );

  return (
    <EmptyState
      icon={CalendarDays}
      title={title}
      description={description}
      actions={[
        ...(season
          ? [{ label: `View ${season.name} recap`, href: historySeasonHref(season.id) }]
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
