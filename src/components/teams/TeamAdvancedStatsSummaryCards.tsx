import { Minus, Target, TrendingDown, TrendingUp, Trophy, Zap } from 'lucide-react';

import type { TeamAdvancedStats } from '@/hooks/teams/seasonBreakdown';
import { cn } from '@/lib/utils';
import { getPowerScoreColor } from '@/utils/colors';

const TREND_LABELS: Record<TeamAdvancedStats['powerScoreTrend'], string> = {
  improving: 'Improving',
  declining: 'Declining',
  stable: 'Stable',
};

interface TeamAdvancedStatsSummaryCardsProps {
  advancedStats: TeamAdvancedStats;
}

export const TeamAdvancedStatsSummaryCards = ({
  advancedStats,
}: TeamAdvancedStatsSummaryCardsProps) => {
  const TrendIcon =
    advancedStats.powerScoreTrend === 'improving'
      ? TrendingUp
      : advancedStats.powerScoreTrend === 'declining'
        ? TrendingDown
        : Minus;

  const trendColor =
    advancedStats.powerScoreTrend === 'improving'
      ? 'text-emerald-700 dark:text-emerald-400'
      : advancedStats.powerScoreTrend === 'declining'
        ? 'text-red-600 dark:text-red-400'
        : 'text-muted-foreground';

  // The seasons the trend really compares. None: there is no trend to name.
  const trendCounts = advancedStats.powerScoreTrendCounts;
  const average = advancedStats.averagePowerScore;
  // The only scores there are come from before a corrected result.
  const isInReview = advancedStats.seasons.some((season) => season.correction);

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
      <div className="paper-panel p-3 rounded-lg bg-muted/50 border border-border">
        <div className="flex items-center gap-2 mb-1">
          <Target size={14} className="text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Seasons Played</span>
        </div>
        <div className="font-mono text-lg font-semibold">{advancedStats.seasons.length}</div>
      </div>
      <div className="paper-panel p-3 rounded-lg bg-muted/50 border border-border">
        <div className="flex items-center gap-2 mb-1">
          <Zap size={14} className="text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Avg Power Score</span>
        </div>
        {average === null ? (
          <div className="text-sm font-medium">{isInReview ? 'Under review' : '—'}</div>
        ) : (
          <div className={cn('font-mono text-lg font-semibold', getPowerScoreColor(average))}>
            {average.toFixed(1)}
          </div>
        )}
      </div>
      <div className="paper-panel p-3 rounded-lg bg-muted/50 border border-border">
        <div className="flex items-center gap-2 mb-1">
          <TrendIcon size={14} className={trendColor} />
          <span className="text-xs text-muted-foreground">Long-term Power</span>
        </div>
        <div className={cn('font-medium text-sm', trendColor)}>
          {trendCounts ? TREND_LABELS[advancedStats.powerScoreTrend] : 'Needs 2 seasons'}
        </div>
        {trendCounts && (
          <div className="text-xs text-muted-foreground">
            Last {trendCounts.recent} vs previous {trendCounts.previous}{' '}
            {trendCounts.previous === 1 ? 'season' : 'seasons'}
          </div>
        )}
      </div>
      <div className="paper-panel p-3 rounded-lg bg-muted/50 border border-border">
        <div className="flex items-center gap-2 mb-1">
          <Trophy size={14} className="text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Championships</span>
        </div>
        <div className="font-mono text-lg font-semibold">
          {advancedStats.seasons.filter((s) => s.isChampion).length}
        </div>
      </div>
    </div>
  );
};
