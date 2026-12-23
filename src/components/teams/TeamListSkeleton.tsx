import React from 'react';

import { Card } from '@/components/ui/card';
import { ShimmerSkeleton } from '@/components/ui/shimmer-skeleton';

interface TeamListSkeletonProps {
  viewMode: 'grid' | 'list';
}

const skeletons = ['team-skel-1', 'team-skel-2', 'team-skel-3'];
const innerSkeletons = ['team-stat-1', 'team-stat-2', 'team-stat-3', 'team-stat-4'];

// Same shape as a compact list row: name, division, two lines of figures, players.
const ListCardDetailsSkeleton: React.FC<{ skKey: string }> = ({ skKey }) => (
  <div className="flex flex-col grow min-w-0 gap-2 p-3 md:p-4">
    <div className="flex justify-between">
      <ShimmerSkeleton variant="input" className="h-6 w-1/2" />
      <ShimmerSkeleton variant="input" className="h-6 w-8" />
    </div>
    <ShimmerSkeleton variant="input" className="h-5 w-1/4" />
    <div className="grid grid-cols-2 gap-x-4 md:gap-x-6 gap-y-1">
      {innerSkeletons.map((innerKey) => (
        <ShimmerSkeleton key={`${skKey}-${innerKey}`} variant="input" className="h-4 w-full" />
      ))}
    </div>
    <ShimmerSkeleton variant="input" className="h-5 w-2/3" />
  </div>
);

export const TeamListSkeleton: React.FC<TeamListSkeletonProps> = ({ viewMode }) => {
  if (viewMode === 'list') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 sm:gap-4">
        {skeletons.map((skKey) => (
          <Card key={skKey} className="overflow-hidden">
            <div className="flex">
              <div className="shrink-0 w-24 sm:w-32 md:w-40 bg-muted/50 flex items-center justify-center p-2">
                {/* Team logos are square, so the placeholder is too. */}
                <ShimmerSkeleton variant="card" className="w-full aspect-square rounded-none" />
              </div>
              <ListCardDetailsSkeleton skKey={skKey} />
            </div>
          </Card>
        ))}
      </div>
    );
  }

  // Grid view skeleton
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
      {skeletons.map((skKey) => (
        <Card key={skKey} className="overflow-hidden h-[220px] flex flex-col">
          <ShimmerSkeleton variant="card" className="h-24 w-full rounded-none" />
          <div className="p-4 space-y-4 grow">
            <div className="flex justify-between">
              <ShimmerSkeleton variant="input" className="h-5 w-2/3" />
              <ShimmerSkeleton variant="input" className="h-5 w-6" />
            </div>
            <ShimmerSkeleton variant="input" className="h-4 w-1/4" />
            <div className="grid grid-cols-2 gap-2">
              <ShimmerSkeleton variant="input" className="h-14 w-full" />
              <ShimmerSkeleton variant="input" className="h-14 w-full" />
            </div>
            <ShimmerSkeleton variant="input" className="h-4 w-full mt-auto" />
          </div>
        </Card>
      ))}
    </div>
  );
};
