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
  /** What the page says when it does not know of results for this night. */
  title: string;
  description: string;
  onViewTimeslots: () => void;
}

/**
 * Upcoming or Completed on a night of a past season. Its results are on the
 * History page, so the main button goes to that season there and takes the
 * night along. The words and the button come from the same answer: with results
 * they name the night, and never say that there are none. Else the button names
 * the season.
 * Only the way to the timeslots shows with no season found, with
 * one whose playoffs still run, or while the seasons load.
 */
export const PastSeasonNight: React.FC<PastSeasonNightProps> = ({
  nightKey,
  title,
  description,
  onViewTimeslots,
}) => {
  const { data: seasons, isLoading: isFindingSeason } = useHistoricalSeasons();
  // Newest first, as the service reads them. The end date is no help: a season
  // can end before its playoffs do.
  const nightSeason = seasons?.find(({ start_date }) => start_date <= nightKey);
  // A season still being played has no recap yet. Never offer an older one.
  const isOver = !nightSeason?.is_active && !nightSeason?.playoffs_active;
  const season = isOver ? nightSeason : undefined;

  const { data: results, isLoading: isReading } = useSeasonNight(season?.id, nightKey);
  const day = format(leagueDayDate(nightKey), 'MMMM d');
  const count = results?.length ?? 0;

  const text = () => {
    if (count > 0) {
      return {
        title: `${day} results are in ${season?.name} history`,
        description: count === 1 ? 'This night has 1 result.' : `This night has ${count} results.`,
      };
    }
    if (isFindingSeason || isReading) {
      return { title: `Looking for the ${day} results`, description: 'This takes a moment.' };
    }
    // The read failed, or it waits for a signal. That is not "no results".
    if (season && !results) {
      return {
        title: `The ${day} results could not be checked`,
        description: `Look for them in the ${season.name} recap.`,
      };
    }
    return { title, description };
  };

  return (
    <EmptyState
      icon={CalendarDays}
      {...text()}
      actions={[
        ...(season
          ? [
              {
                label: count > 0 ? `View ${day} results` : `View ${season.name} recap`,
                href: historySeasonHref(season.id, nightKey),
              },
            ]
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
