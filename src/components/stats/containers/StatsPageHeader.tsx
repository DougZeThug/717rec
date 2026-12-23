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
  onShowMore,
  headingRef,
}: StatsPageHeaderProps) => {
  const isMobile = useIsMobile();

  return (
    <div className="mt-1 mb-2 md:mb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <div className="flex flex-wrap items-center gap-1">
          <PageHeader
            title="Standings"
            withGradient
            className="paper-page-title mb-0"
            headingRef={headingRef}
          />
          <PowerScoreInfoPopover />
        </div>
        <div className="ml-auto flex items-center gap-3">
          {onRefresh && (
            <LastUpdated
              updatedAt={updatedAt}
              isRefreshing={isRefreshing}
              onRefresh={onRefresh}
              refreshFailed={refreshFailed}
            />
          )}
          {/* A phone has this link under the rows, with the other extra stats. */}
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
