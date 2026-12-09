import React from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import type { WeeklyRecapData } from '@/services/weeklyRecap/WeeklyRecapService';
import { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';

import PaperSection from './PaperSection';
import WeeklyRecapHeader from './WeeklyRecapHeader';
import { hasVisibleMovers } from './weeklyRecapMovers';
import MoversSection from './WeeklyRecapMoversSection';
import StreaksSection from './WeeklyRecapStreaksSection';
import UpsetsSection from './WeeklyRecapUpsetsSection';

interface WeeklyRecapCardProps {
  data: WeeklyRecapData;
  risers: WeeklyPowerScoreTrend[];
  faller?: WeeklyPowerScoreTrend;
}

const WeeklyRecapCard: React.FC<WeeklyRecapCardProps> = ({ data, risers, faller }) => {
  const { shouldApplyWinter } = useSeasonalTheme();
  const hasUpsets = data.upsets.length > 0;
  const hasStreaks = data.hotStreaks.length > 0;
  // Must match the filtering inside MoversSection, or the dividers and the
  // whole-card empty check disagree with what actually renders.
  const hasMovers = hasVisibleMovers(risers, faller);
  if (!hasUpsets && !hasStreaks && !hasMovers) return null;

  const sections = (
    <>
      <UpsetsSection upsets={data.upsets} winter={shouldApplyWinter} />
      {hasUpsets && hasStreaks && <div className="hidden md:block border-t border-border/50" />}
      <StreaksSection streaks={data.hotStreaks} winter={shouldApplyWinter} />
      {(hasUpsets || hasStreaks) && hasMovers && <div className="border-t border-border/50" />}
      <MoversSection risers={risers} faller={faller} winter={shouldApplyWinter} mode={data.mode} />
    </>
  );

  if (!shouldApplyWinter) {
    const label =
      data.mode === 'playoffs'
        ? 'Playoffs'
        : data.weekNumber !== null
          ? `Week ${data.weekNumber}`
          : undefined;
    return (
      <PaperSection title="Weekly Recap" meta={label}>
        <div className="space-y-3 p-3 md:space-y-5 md:p-6">{sections}</div>
      </PaperSection>
    );
  }

  return (
    <Card
      className={cn(
        'relative overflow-hidden',
        shouldApplyWinter ? 'winter-card-full' : 'border-border bg-card bg-none'
      )}
      style={{ minHeight: '160px' }}
    >
      {shouldApplyWinter && (
        <div className="absolute inset-0 opacity-50 bg-gradient-to-r from-cyan-500/5 via-transparent to-violet-500/5" />
      )}
      <CardContent className="relative p-3 md:p-6 space-y-3 md:space-y-5">
        <WeeklyRecapHeader
          weekNumber={data.weekNumber}
          mode={data.mode}
          winter={shouldApplyWinter}
        />
        {sections}
      </CardContent>
    </Card>
  );
};

export default WeeklyRecapCard;
