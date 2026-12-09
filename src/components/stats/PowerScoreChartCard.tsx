import { useTheme } from 'next-themes';
import React, { lazy, Suspense } from 'react';

import AnimatedChartWrapper from '@/components/ui/animated-chart-wrapper';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import { animations } from '@/styles/design-system';
import { PowerScoreDataItem } from '@/types/chart';

const PowerScoreChart = lazy(() => import('./PowerScoreChart'));

interface PowerScoreChartCardProps {
  data: PowerScoreDataItem[];
}

const PowerScoreChartBody: React.FC<{ data: PowerScoreDataItem[]; isMobile: boolean }> = ({
  data,
  isMobile,
}) => (
  <CardContent className={isMobile ? 'p-2 pt-1' : 'p-4 pt-2'}>
    <Suspense fallback={<Skeleton className="h-[240px] w-full rounded-xl" />}>
      <PowerScoreChart data={data} />
    </Suspense>
  </CardContent>
);

const PowerScoreChartCard: React.FC<PowerScoreChartCardProps> = ({ data }) => {
  const { resolvedTheme } = useTheme();
  const isMobile = useIsMobile();

  return (
    <AnimatedChartWrapper delay={0.1}>
      <Card
        className={cn(
          'paper-panel bg-card text-foreground border border-border rounded-xl shadow-xs',
          animations.fadeInSlideUp,
          'animation-delay-200'
        )}
      >
        <CardHeader
          className={cn('paper-panel-head', isMobile ? 'py-2 px-3' : 'pb-1.5')}
          style={
            resolvedTheme === 'light'
              ? {
                  borderBottom: '1px solid hsl(var(--border))',
                  borderTopLeftRadius: 12,
                  borderTopRightRadius: 12,
                  background: 'hsl(var(--background))',
                }
              : {}
          }
        >
          <CardTitle
            className={cn(
              'paper-title font-semibold font-inter tracking-wide text-foreground uppercase',
              isMobile ? 'text-base' : 'text-lg'
            )}
            style={{ letterSpacing: '.03em' }}
          >
            Top {isMobile ? '5' : '8'} Power Scores
          </CardTitle>
          {!isMobile && (
            <CardDescription className="text-sm text-muted-foreground font-inter">
              Elite team performance ranking
            </CardDescription>
          )}
        </CardHeader>
        <PowerScoreChartBody data={data} isMobile={isMobile} />
      </Card>
    </AnimatedChartWrapper>
  );
};

export default PowerScoreChartCard;
