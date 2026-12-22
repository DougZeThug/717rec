import { Lightbulb } from 'lucide-react';
import type { Ref } from 'react';
import { useNavigate } from 'react-router';

import PageHeader from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { LastUpdated } from '@/components/ui/LastUpdated';
import SeasonBadge from '@/components/ui/season-badge';
import { useIsMobile } from '@/hooks/useMobile';
import { ICON_SIZES, ICON_STROKE } from '@/styles/icon-system';

interface StatsPageHeaderProps {
  /** When the standings data last arrived (ms), whether it is refreshing, and how to ask again. */
  updatedAt?: number;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  /** The last refresh failed; the standings on screen are the last that loaded. */
  refreshFailed?: boolean;
  /**
   * The first load is under way. Holds the "Updated" line's place, so the rows
   * below do not move down when it arrives with them.
   */
  loading?: boolean;
  /** The page h1, focusable, for the page to move focus to after a retry. */
  headingRef?: Ref<HTMLHeadingElement>;
}

const StatsPageHeader = ({
  updatedAt = 0,
  isRefreshing = false,
  onRefresh,
  refreshFailed = false,
  loading = false,
  headingRef,
}: StatsPageHeaderProps) => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  return (
    <div className="mt-1 @container">
      {/* The visible title below is desktop-only, so a phone had no h1 at all
          and a screen reader landed on the page with nothing naming it. */}
      {isMobile && (
        <h1 ref={headingRef} tabIndex={-1} className="sr-only">
          Standings
        </h1>
      )}
      <div className="flex @max-[18rem]:flex-wrap gap-y-2 items-center justify-between mb-3">
        <SeasonBadge />
        {isMobile && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/insights')}
            className="paper-button shrink-0"
          >
            <Lightbulb
              size={ICON_SIZES.md}
              strokeWidth={ICON_STROKE.normal}
              className="paper-bulb mr-1.5 text-yellow-500"
            />
            Insights
          </Button>
        )}
      </div>
      {onRefresh && (
        <LastUpdated
          updatedAt={updatedAt}
          isRefreshing={isRefreshing}
          onRefresh={onRefresh}
          refreshFailed={refreshFailed}
          className="mb-2"
        />
      )}
      {onRefresh && loading && !updatedAt && (
        // The line's own height (its 44px button) and margin.
        <div className="mb-2 h-11" aria-hidden="true" />
      )}
      {!isMobile && (
        <div className="flex justify-between items-start">
          <PageHeader
            title="Standings"
            withGradient
            className="paper-page-title"
            headingRef={headingRef}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/insights')}
            className="paper-button shrink-0 mt-1"
          >
            <Lightbulb
              size={ICON_SIZES.md}
              strokeWidth={ICON_STROKE.normal}
              className="paper-bulb mr-1.5 text-yellow-500"
            />
            Insights
          </Button>
        </div>
      )}
    </div>
  );
};

export default StatsPageHeader;
