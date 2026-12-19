import { Trophy } from 'lucide-react';
import React from 'react';

import { Skeleton } from '@/components/ui/skeleton';
import { useBalancedRows } from '@/hooks/useBalancedRows';
import { useTeamBadges } from '@/hooks/useTeamBadges';
import { cn } from '@/lib/utils';
import { TeamBadgeEvent } from '@/types/badges';
import { getBadgeConfig } from '@/utils/badgeConfig';
import { errorLog } from '@/utils/logger';

import { TeamBadge } from './TeamBadge';

interface TeamBadgeCollectionProps {
  teamId: string;
  size?: 'sm' | 'md' | 'lg';
  maxDisplay?: number;
  orientation?: 'horizontal' | 'vertical';
  className?: string;
  showEmptyState?: boolean;
  prefetchedBadges?: TeamBadgeEvent[];
  /** False inside a link: the badges then stay plain tooltip targets. See TeamBadge. */
  interactive?: boolean;
  /** Extra classes for each badge, e.g. a 44px hit area where the gap allows it. */
  badgeClassName?: string;
  /**
   * Split a wrapping row into even lines (eight seals: 4 + 4, not 6 + 2).
   * One line stays one line. For a centred trophy case; see useBalancedRows.
   */
  balanceRows?: boolean;
}

// A placeholder as big as the badge that replaces it (TeamBadge's SIZE_CLASSES:
// bigger on a phone, below md). A smaller one let the team page jump down when
// the trophy case arrived. A large stamp sizes itself, so lg keeps its square.
const SKELETON_SIZE = {
  sm: 'size-8 md:size-6',
  md: 'size-10 md:size-8',
  lg: 'size-8',
} as const;

const TeamBadgeCollection: React.FC<TeamBadgeCollectionProps> = ({
  teamId,
  size = 'md',
  maxDisplay = 6,
  orientation = 'horizontal',
  className,
  showEmptyState = false,
  prefetchedBadges,
  interactive = true,
  badgeClassName,
  balanceRows = false,
}) => {
  // Skip the per-team query when prefetched data is provided
  const {
    data: fetchedBadges,
    isLoading,
    error,
  } = useTeamBadges(prefetchedBadges !== undefined ? '' : teamId);

  const badges = prefetchedBadges ?? fetchedBadges;
  // Before the early returns: a hook must run on every render. It counts what
  // is drawn, so it is 0 (no capping) while the badges load.
  const allCount = badges?.length ?? 0;
  const shownCount = maxDisplay ? Math.min(maxDisplay, allCount) : allCount;
  const balanced = useBalancedRows<HTMLDivElement>(balanceRows ? shownCount : 0);

  if (!prefetchedBadges && isLoading) {
    return (
      <div
        className={cn(
          'flex gap-1',
          orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
          className
        )}
      >
        {['badge-skel-1', 'badge-skel-2', 'badge-skel-3'].map((sk) => (
          <Skeleton key={sk} className={cn(SKELETON_SIZE[size], 'rounded-lg')} />
        ))}
      </div>
    );
  }

  if (!prefetchedBadges && error) {
    errorLog('Error loading badges:', error);
    return null;
  }

  if (!badges || badges.length === 0) {
    if (!showEmptyState) {
      return null;
    }
    return (
      <div className="text-center py-6">
        <Trophy className="size-8 mx-auto text-muted-foreground/50 mb-2" />
        <p className="text-sm text-muted-foreground">No achievements yet</p>
        <p className="text-xs text-muted-foreground/70 mt-1">
          Keep competing to earn badges and trophies!
        </p>
      </div>
    );
  }

  // Sort badges by priority: championships first, then by date
  const sortedBadges = [...badges].sort((a, b) => {
    const configA = getBadgeConfig(a.badge_type);
    const configB = getBadgeConfig(b.badge_type);

    // Championships first
    if (configA.category === 'championship' && configB.category !== 'championship') return -1;
    if (configA.category !== 'championship' && configB.category === 'championship') return 1;

    // Then by awarded date (most recent first)
    return new Date(b.awarded_at).getTime() - new Date(a.awarded_at).getTime();
  });

  // Limit display
  const displayBadges = maxDisplay ? sortedBadges.slice(0, maxDisplay) : sortedBadges;
  const hiddenCount = badges.length - displayBadges.length;

  return (
    <div
      ref={balanceRows ? balanced.ref : undefined}
      style={balanceRows ? balanced.style : undefined}
      className={cn(
        'flex gap-1 items-center',
        orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
        className
      )}
    >
      {displayBadges.map((badgeEvent) => (
        <TeamBadge
          key={badgeEvent.id}
          badge={badgeEvent}
          size={size}
          interactive={interactive}
          className={badgeClassName}
        />
      ))}
      {hiddenCount > 0 && (
        <div
          className={cn(
            'paper-badge-more flex items-center justify-center rounded-lg bg-muted text-muted-foreground text-xs font-medium',
            size === 'sm' ? 'size-5' : size === 'md' ? 'size-6' : 'size-8'
          )}
        >
          +{hiddenCount}
        </div>
      )}
    </div>
  );
};

export default TeamBadgeCollection;
