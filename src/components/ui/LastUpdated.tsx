import { format } from 'date-fns';
import { RefreshCw } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface LastUpdatedProps {
  /** When the data last arrived, in ms (TanStack Query's `dataUpdatedAt`). 0 means never. */
  updatedAt: number;
  /** True while a refresh is under way. */
  isRefreshing: boolean;
  onRefresh: () => void;
  /**
   * The last refresh failed, and what is on screen is the last data that
   * loaded. The line says so, with a Try again button, so the page can keep
   * showing that data instead of swapping it for an error.
   */
  refreshFailed?: boolean;
  className?: string;
  /** Extra classes for the button, for a place whose ground is not the page's. */
  buttonClassName?: string;
}

/**
 * "Updated 2:41 PM" with a refresh button.
 *
 * League night is when these pages matter most, and the data moves under them.
 * Without this a page gave no hint how old it was and no way to ask for new
 * numbers short of reloading.
 *
 * After a failed refresh it reads "Could not refresh. Showing the last loaded
 * data (2:41 PM)." instead. A dropped poll on venue wifi used to replace the
 * whole page with an error card, although the data it already had was fine.
 */
export const LastUpdated: React.FC<LastUpdatedProps> = ({
  updatedAt,
  isRefreshing,
  onRefresh,
  refreshFailed = false,
  className,
  buttonClassName,
}) => {
  // Before any data there is no line and no button, only the empty status
  // region (sr-only, out of the layout). A live region has to be in the page
  // before its text changes, so the first "Updated …" is read out: a page that
  // recovers from a failed first load says so. Same element in both cases.
  const hasTime = updatedAt > 0;
  // A no-break space, so the time stays whole where the line has to wrap.
  const shownAt = hasTime ? format(new Date(updatedAt), 'h:mm\u00a0a') : '';
  const failedLine = `Could not refresh. Showing the last loaded data (${shownAt}).`;
  let statusText = '';
  if (hasTime) {
    statusText = refreshFailed ? failedLine : `Updated ${format(new Date(updatedAt), 'h:mm:ss a')}`;
  }

  return (
    <div
      className={
        hasTime
          ? cn('flex items-center justify-end gap-1 text-xs text-muted-foreground', className)
          : 'sr-only'
      }
    >
      {hasTime && (
        <span aria-hidden="true">{refreshFailed ? failedLine : `Updated ${shownAt}`}</span>
      )}
      {/* For a screen reader. Seconds are in the text on purpose: the visible
          time changes only on the minute, so two refreshes inside one minute
          would read the same and the second would never be announced. One
          region for both lines, so a failed refresh is announced too. */}
      <span role="status" aria-live="polite" className="sr-only">
        {statusText}
      </span>
      {hasTime &&
        (refreshFailed ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            className={cn('gap-1 text-xs', buttonClassName)}
          >
            <RefreshCw
              className={cn('size-4', isRefreshing && 'animate-spin')}
              aria-hidden="true"
            />
            Try again
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh"
            className={buttonClassName}
          >
            <RefreshCw
              className={cn('size-4', isRefreshing && 'animate-spin')}
              aria-hidden="true"
            />
          </Button>
        ))}
    </div>
  );
};
