import { Filter, Search, X } from 'lucide-react';
import React from 'react';

import { EmptyState } from '@/components/ui/empty-state';

interface FilteredOutEmptyStateProps {
  onClearFilters?: () => void;
}

/**
 * The list is empty because of a chip, not because the league has nothing on.
 *
 * The ordinary empty states here make a claim about the season — "check back
 * soon for new match schedules", "nothing scheduled for Thu Sep 10" — which
 * would be a lie when the reader's own division or team filter caused it
 * (UX audit SC-02).
 */
export const FilteredOutEmptyState: React.FC<FilteredOutEmptyStateProps> = ({ onClearFilters }) => (
  <EmptyState
    icon={Filter}
    title="No matches match these filters"
    description="Nothing here is in the division or team you picked. Clear the filters to see every match."
    actions={
      onClearFilters
        ? [
            {
              label: 'Clear filters',
              onClick: onClearFilters,
              variant: 'default' as const,
              icon: Filter,
            },
          ]
        : []
    }
  />
);

interface NoTeamFoundProps {
  /** The typed search, as the page repeats it (echoSearch). */
  search: string;
  /** The night on screen: "THU 11.19". */
  day: string;
  /** A division or My team is on too, so the search alone may not be the cause. */
  hasFilters: boolean;
  onClear: () => void;
}

/** Timeslots: the night has teams, and the search leaves none of them. */
export const NoTeamFound: React.FC<NoTeamFoundProps> = ({ search, day, hasFilters, onClear }) => (
  <EmptyState
    icon={Search}
    title={
      hasFilters
        ? 'Nothing matches your search and filters.'
        : `No team called "${search}" on ${day}.`
    }
    description="Check the spelling, or clear to see every team of this night."
    actions={[{ label: 'Clear', onClick: onClear, icon: X }]}
  />
);
