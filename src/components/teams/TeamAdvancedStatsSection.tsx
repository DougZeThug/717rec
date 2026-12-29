import { BarChart3 } from 'lucide-react';
import React, { useState } from 'react';

import { correctedSeason, FinishReview } from '@/components/teams/seasonCard/finishReview';
import { SubsectionHeading } from '@/components/teams/shared/SubsectionHeading';
import { TeamAdvancedStatsInsightsTab } from '@/components/teams/TeamAdvancedStatsInsightsTab';
import { TeamAdvancedStatsSeasonsTab } from '@/components/teams/TeamAdvancedStatsSeasonsTab';
import { ErrorDisplay } from '@/components/ui/error-display';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTeamSeasonBreakdown } from '@/hooks/teams/seasonBreakdown';

interface TeamAdvancedStatsSectionProps {
  teamId: string;
}

const TeamAdvancedStatsSection: React.FC<TeamAdvancedStatsSectionProps> = ({ teamId }) => {
  const { advancedStats: stored, isLoading, error, refetch } = useTeamSeasonBreakdown(teamId);
  const correction = React.useContext(FinishReview);
  const advancedStats =
    stored && correction
      ? {
          ...stored,
          seasons: stored.seasons.map((row) => correctedSeason(row, correction)),
          bestSeason: stored.bestSeason && correctedSeason(stored.bestSeason, correction),
          worstSeason: stored.worstSeason && correctedSeason(stored.worstSeason, correction),
        }
      : stored;
  const [expandedSeasons, setExpandedSeasons] = useState<Set<string>>(new Set());

  const toggleSeason = (seasonId: string) => {
    setExpandedSeasons((prev) => {
      const next = new Set(prev);
      if (next.has(seasonId)) {
        next.delete(seasonId);
      } else {
        next.add(seasonId);
      }
      return next;
    });
  };

  let content: React.ReactNode;
  if (isLoading || correction === null) {
    content = (
      <div className="space-y-4">
        <Skeleton className="h-8 w-full" />
        {['adv-stats-row-1', 'adv-stats-row-2', 'adv-stats-row-3'].map((k) => (
          <Skeleton key={k} className="h-12 w-full" />
        ))}
      </div>
    );
  } else if (error) {
    content = (
      <ErrorDisplay
        variant="inline"
        error="We couldn't load advanced stats. Please try again."
        onRetry={() => {
          // skipcq: JS-0098 -- `void` marks the promise from refetch() as deliberately not awaited.
          void refetch();
        }}
      />
    );
  } else if (!advancedStats || advancedStats.seasons.length === 0) {
    content = (
      <div className="text-center py-8">
        <BarChart3 className="size-10 mx-auto text-muted-foreground/40 mb-3" />
        <p className="text-sm font-medium text-muted-foreground">No advanced stats available</p>
        <p className="text-xs text-muted-foreground/70 mt-1">
          Stats will appear after completing seasons
        </p>
      </div>
    );
  } else {
    content = (
      <Tabs defaultValue="seasons" className="paper-tabs w-full">
        <TabsList className="grid w-full grid-cols-2 mb-4">
          <TabsTrigger value="seasons" className="text-xs md:text-sm">
            Season-by-Season
          </TabsTrigger>
          <TabsTrigger value="insights" className="text-xs md:text-sm">
            Insights
          </TabsTrigger>
        </TabsList>

        <TabsContent value="seasons">
          <TeamAdvancedStatsSeasonsTab
            advancedStats={advancedStats}
            expandedSeasons={expandedSeasons}
            onToggleSeason={toggleSeason}
          />
        </TabsContent>

        <TabsContent value="insights">
          <TeamAdvancedStatsInsightsTab advancedStats={advancedStats} />
        </TabsContent>
      </Tabs>
    );
  }

  return (
    <div>
      <SubsectionHeading icon={BarChart3}>Advanced Stats</SubsectionHeading>
      {content}
    </div>
  );
};

export default React.memo(TeamAdvancedStatsSection);
