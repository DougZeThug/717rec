import { ArrowDown } from 'lucide-react';
import type { Ref } from 'react';

import PageHeader from '@/components/layout/PageHeader';
import { LastUpdated } from '@/components/ui/LastUpdated';
import SeasonBadge from '@/components/ui/season-badge';
import { useIsMobile } from '@/hooks/useMobile';

import { InsightsLink } from '../InsightsLink';
import { PowerScoreInfoPopover } from '../PowerScoreInfoPopover';

interface StatsPageHeaderProps {
  /** When the standings data last arrived (ms), whether it is refreshing, and how to ask again. */
  updatedAt?: number;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  /** The last refresh failed; the standings on screen are the last that loaded. */
  refreshFailed?: boolean;
  /** The first load is under way: holds the "Updated" line's place. */
  loading?: boolean;
  /** Phone: goes to the extra stats under the rows. Left out while there are no rows. */
  onShowMore?: () => void;
  /** The page h1, focusable, for the page to move focus to after a retry. */
  headingRef?: Ref<HTMLHeadingElement>;
}

const StatsPageHeader = ({
  updatedAt = 0,
  isRefreshing = false,
  onRefresh,
  refreshFailed = false,
  loading = false,
  onShowMore,
  headingRef,
}: StatsPageHeaderProps) => {
  const isMobile = useIsMobile();

  return (
    <div className="mt-1 mb-2 md:mb-4">
      <div className="flex flex-wrap items-center justify-between md:gap-x-3">
        <div className="flex flex-wrap items-center md:gap-1">
          <PageHeader
            title="Standings"
            withGradient
            className="paper-page-title mb-0"
            headingRef={headingRef}
          />
          {/* On a phone the button's own padding is the space around it, so the
              "Updated" line fits beside the title on a 360px screen. */}
          <span className="-ml-1 -mr-2 md:mx-0">
            <PowerScoreInfoPopover />
          </span>
        </div>
        <div className="ml-auto flex items-center gap-3">
          {onRefresh && (
            <LastUpdated
              updatedAt={updatedAt}
              isRefreshing={isRefreshing}
              onRefresh={onRefresh}
              refreshFailed={refreshFailed}
              className="-mr-2 md:mr-0"
            />
          )}
          {/* The line's own size while it loads: on a narrow phone it takes a
              row of its own, and the rows below must not move when it arrives. */}
          {onRefresh && loading && !updatedAt && (
            <div
              aria-hidden="true"
              data-testid="updated-space"
              className="invisible flex h-11 items-center pr-10 text-xs"
            >
              Updated 10:00 PM
            </div>
          )}
          {/* A phone has this link in the page body: under the rows, with the other
              extra stats, or under the message when there are no rows. */}
          {!isMobile && <InsightsLink />}
        </div>
      </div>
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-2">
        <SeasonBadge className="border-0 bg-transparent px-0 hover:bg-transparent" />
        {onShowMore && (
          <button
            type="button"
            onClick={onShowMore}
            // 44px to tap, 24px in the layout.
            className="paper-mono -my-2.5 ml-auto inline-flex min-h-11 shrink-0 items-center text-xs text-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-current"
          >
            More stats
            <ArrowDown className="ml-1 size-3" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};

export default StatsPageHeader;
