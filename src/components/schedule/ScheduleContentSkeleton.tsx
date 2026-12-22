import React from 'react';

import { ShimmerSkeleton } from '@/components/ui/shimmer-skeleton';
import { Tabs, TabsContent } from '@/components/ui/tabs';

import MatchCardSkeleton from './MatchCardSkeleton';

interface ScheduleContentSkeletonProps {
  activeTab: string;
  /** The same tab row the loaded page draws (ScheduleToolbar). */
  toolbar: React.ReactNode;
}

const ScheduleContentSkeleton: React.FC<ScheduleContentSkeletonProps> = ({
  activeTab,
  toolbar,
}) => (
  <Tabs value={activeTab} className="mb-6">
    {toolbar}
    {/* One time group: its 44px head, then cards where the first ones will be. */}
    <TabsContent value={activeTab} className="mt-0">
      <ShimmerSkeleton className="h-11 w-full" />
      <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2 lg:grid-cols-3">
        <MatchCardSkeleton />
        <MatchCardSkeleton />
        <MatchCardSkeleton />
      </div>
    </TabsContent>
  </Tabs>
);

export default ScheduleContentSkeleton;
