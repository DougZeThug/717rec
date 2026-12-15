import React from 'react';

import type { WeeklyRecapData } from '@/services/weeklyRecap/WeeklyRecapService';
import { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';

import PaperSection from './PaperSection';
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
  const hasUpsets = data.upsets.length > 0;
  const hasStreaks = data.hotStreaks.length > 0;
  // Must match the filtering inside MoversSection, or the dividers and the
  // whole-card empty check disagree with what actually renders.
  const hasMovers = hasVisibleMovers(risers, faller);
  if (!hasUpsets && !hasStreaks && !hasMovers) return null;

  const label =
    data.mode === 'playoffs'
      ? 'Playoffs'
      : data.weekNumber !== null
        ? `Week ${data.weekNumber}`
        : undefined;
  return (
    <PaperSection title="Weekly Recap" meta={label}>
      <div className="space-y-3 p-3 md:space-y-5 md:p-6">
        <UpsetsSection upsets={data.upsets} />
        {hasUpsets && hasStreaks && <div className="hidden md:block border-t border-border/50" />}
        <StreaksSection streaks={data.hotStreaks} />
        {(hasUpsets || hasStreaks) && hasMovers && <div className="border-t border-border/50" />}
        <MoversSection risers={risers} faller={faller} mode={data.mode} />
      </div>
    </PaperSection>
  );
};

export default WeeklyRecapCard;
