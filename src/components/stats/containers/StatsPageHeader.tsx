import { Lightbulb } from 'lucide-react';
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
}

const StatsPageHeader = ({
  updatedAt = 0,
  isRefreshing = false,
  onRefresh,
  refreshFailed = false,
}: StatsPageHeaderProps) => {
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  return (
    <div className="mt-1">
      {/* The visible title below is desktop-only, so a phone had no h1 at all
          and a screen reader landed on the page with nothing naming it. */}
      {isMobile && <h1 className="sr-only">Standings</h1>}
      <div className="flex items-center justify-between mb-3">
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
      {!isMobile && (
        <div className="flex justify-between items-start">
          <PageHeader title="Standings" withGradient className="paper-page-title" />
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
