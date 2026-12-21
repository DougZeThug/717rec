import React from 'react';

import { seasonAnchorId } from '@/utils/historyLinks';

import { Season } from './seasonAccordionTypes';

interface SeasonAccordionHeaderProps {
  season: Season;
  dateRange: string | null;
  teamCount: number;
  matchCount: number;
  isLoading: boolean;
}

/**
 * "Active" while a season is running. A finished season shows no tag, because
 * the Champions panel already says it.
 */
const SeasonStatusPill: React.FC<{ season: Season }> = ({ season }) => {
  if (!season.is_active) return null;

  return (
    <span className="paper-tag paper-tag-solid px-2 py-0.5 bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300 rounded-full text-xs font-medium shrink-0">
      Active
    </span>
  );
};

/** "26 teams · 104 matches", with whichever halves there are. */
const SeasonCounts: React.FC<{
  teamCount: number;
  matchCount: number;
}> = ({ teamCount, matchCount }) => {
  const parts = [
    teamCount > 0 ? `${teamCount} teams` : null,
    matchCount > 0 ? `${matchCount} matches` : null,
  ].filter(Boolean);

  if (parts.length === 0) return null;

  return <p className="text-xs mt-0.5 text-muted-foreground">{parts.join(' · ')}</p>;
};

const SeasonAccordionHeader: React.FC<SeasonAccordionHeaderProps> = ({
  season,
  dateRange,
  teamCount,
  matchCount,
  isLoading,
}) => (
  <div className="px-3 pt-3 pb-2 md:px-6 md:pt-5 md:pb-4 border-b border-border">
    <div className="flex items-center justify-between gap-2">
      <div className="flex flex-col gap-0.5 md:flex-row md:items-center md:gap-2 min-w-0">
        {/* The target of a `/history#season-<id>` link: focusable by script only,
            and clear of the sticky top bar when scrolled to. */}
        <h3
          id={seasonAnchorId(season.id)}
          tabIndex={-1}
          className="paper-title paper-season-title scroll-mt-24 text-lg md:text-xl font-bebas uppercase tracking-wide leading-tight md:leading-7 text-foreground"
        >
          {season.name}
        </h3>
        {dateRange && (
          <span className="text-xs font-inter shrink-0 text-muted-foreground">{dateRange}</span>
        )}
      </div>
      <SeasonStatusPill season={season} />
    </div>
    {!isLoading && <SeasonCounts teamCount={teamCount} matchCount={matchCount} />}
  </div>
);

export default SeasonAccordionHeader;
