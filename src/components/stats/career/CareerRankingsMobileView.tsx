import { ArrowDown, ArrowUp, Bolt, Scale } from 'lucide-react';
import React, { useState } from 'react';
import { Link } from 'react-router';

import { PlacementCount } from '@/components/badges/PlacementCount';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { Button } from '@/components/ui/button';
import { EntityCard } from '@/components/ui/entity-card';
import { PowerScoreGauge } from '@/components/ui/power-score-gauge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { CareerRanking } from '@/types/career';
import { getPowerScoreColor, getSosColor } from '@/utils/colors';
import { getWinPercentageColor } from '@/utils/colors/winPercentageColors';
import { formatPowerScore } from '@/utils/powerScore/formatPowerScore';
import { toTeamSlug } from '@/utils/teamSlug';

import { CareerSortOptions } from './types';

interface CareerRankingsMobileViewProps {
  rankings: CareerRanking[];
  sortOptions: CareerSortOptions;
  onSortChange: (field: string) => void;
  /**
   * The cards stand in for the table on a window too narrow for it (a
   * tablet). They then show every column the table has (the playoff record
   * too) and offer a sort for each, in both views.
   */
  wide?: boolean;
}

const formatPercentage = (value: number) => `${(value * 100).toFixed(1)}%`;

/**
 * Rows from here on load their logo only as they near the screen. The first
 * rows fill a phone screen and show their logos at once; the rest of the 51
 * wait, so a cold load does not fetch every logo up front.
 */
const EAGER_LOGO_ROWS = 8;
const logoLoading = (rank: number): 'eager' | 'lazy' => (rank > EAGER_LOGO_ROWS ? 'lazy' : 'eager');

// Same shades as the shared win % colours (4.5:1 or more on the paper).
const gameWinPercentageColorClass = (pct: number) => {
  const val = pct * 100;
  if (val >= 75) return 'text-green-800 dark:text-green-500';
  if (val >= 60) return 'text-blue-700 dark:text-blue-400';
  if (val >= 40) return 'text-orange-800 dark:text-orange-400';
  return 'text-red-700 dark:text-red-400';
};

const CompactRecord: React.FC<{
  ranking: CareerRanking;
  formatPercentage: (v: number) => string;
}> = ({ ranking, formatPercentage }) => (
  <p className="text-xs text-muted-foreground tabular-nums">
    <span className="font-bold">
      {ranking.careerMatchWins}-{ranking.careerMatchLosses}
    </span>
    <span className={cn('ml-1', getWinPercentageColor(ranking.careerWinPercentage))}>
      ({formatPercentage(ranking.careerWinPercentage)})
    </span>
  </p>
);

// Team logo, name and record, linked to the team page (compact card)
const CompactTeamLink: React.FC<{
  ranking: CareerRanking;
  rank: number;
  formatPercentage: (v: number) => string;
}> = ({ ranking, rank, formatPercentage }) => (
  <Link
    to={`/teams/${toTeamSlug(ranking.teamName)}`}
    className="flex items-center gap-2 flex-1 min-w-0 group"
    onClick={(e) => e.stopPropagation()}
  >
    <TeamLogo
      imageUrl={ranking.imageUrl || ranking.logoUrl}
      teamName={ranking.teamName}
      size="sm"
      className="shrink-0"
      decorative
      loading={logoLoading(rank)}
    />
    <div className="min-w-0 flex-1">
      <h3 className="text-sm font-semibold leading-tight text-foreground group-hover:text-primary transition-colors">
        {ranking.teamName}
      </h3>
      <CompactRecord ranking={ranking} formatPercentage={formatPercentage} />
    </div>
  </Link>
);

// Team logo and name, linked to the team page (detailed card)
const DetailedTeamLink: React.FC<{ ranking: CareerRanking; rank: number }> = ({
  ranking,
  rank,
}) => (
  <Link
    to={`/teams/${toTeamSlug(ranking.teamName)}`}
    className="flex items-center gap-2 min-w-0 group"
  >
    <TeamLogo
      imageUrl={ranking.imageUrl || ranking.logoUrl}
      teamName={ranking.teamName}
      size="sm"
      className="shrink-0"
      decorative
      loading={logoLoading(rank)}
    />
    <div className="min-w-0">
      <h3 className="font-semibold text-sm transition-colors truncate text-foreground group-hover:text-primary">
        {ranking.teamName}
      </h3>
    </div>
  </Link>
);

// 2x2 grid of Win %, SOS, Games and Game % (detailed card)
const DetailedStatGrid: React.FC<{
  ranking: CareerRanking;
  formatPercentage: (v: number) => string;
  gameWinPercentageColorClass: (pct: number) => string;
  wide: boolean;
}> = ({ ranking, formatPercentage, gameWinPercentageColorClass, wide }) => (
  <div className={cn('grid gap-1.5 flex-1 min-w-0', wide ? 'grid-cols-5' : 'grid-cols-2')}>
    <div className="paper-stat rounded-md bg-muted/50 px-2 py-1.5">
      <p className="text-xs text-muted-foreground leading-tight">Win %</p>
      <p
        className={cn(
          'text-sm font-bold tabular-nums leading-tight',
          getWinPercentageColor(ranking.careerWinPercentage)
        )}
      >
        {formatPercentage(ranking.careerWinPercentage)}
      </p>
    </div>
    <div className="paper-stat rounded-md bg-muted/50 px-2 py-1.5">
      <p className="text-xs text-muted-foreground leading-tight">SOS</p>
      <p
        className={cn(
          'text-sm font-bold tabular-nums leading-tight',
          getSosColor(ranking.careerSos)
        )}
      >
        {ranking.careerSos.toFixed(3)}
      </p>
    </div>
    <div className="paper-stat rounded-md bg-muted/50 px-2 py-1.5">
      <p className="text-xs text-muted-foreground leading-tight">Games</p>
      <p className="text-sm font-bold tabular-nums text-foreground leading-tight">
        {ranking.careerGameWins}-{ranking.careerGameLosses}
      </p>
    </div>
    <div className="paper-stat rounded-md bg-muted/50 px-2 py-1.5">
      <p className="text-xs text-muted-foreground leading-tight">Game %</p>
      <p
        className={cn(
          'text-sm font-bold tabular-nums leading-tight',
          gameWinPercentageColorClass(ranking.careerGameWinPercentage)
        )}
      >
        {formatPercentage(ranking.careerGameWinPercentage)}
      </p>
    </div>
    {wide && (
      <div className="paper-stat rounded-md bg-muted/50 px-2 py-1.5">
        <p className="text-xs text-muted-foreground leading-tight">Playoff</p>
        <p className="text-sm font-bold tabular-nums text-foreground leading-tight">
          {ranking.careerPlayoffWins > 0 || ranking.careerPlayoffLosses > 0
            ? `${ranking.careerPlayoffWins}-${ranking.careerPlayoffLosses}`
            : '-'}
        </p>
      </div>
    )}
  </div>
);

// Compact card - mirrors standings compact design
const CareerCompactCard: React.FC<{
  ranking: CareerRanking;
  rank: number;
  formatPercentage: (v: number) => string;
}> = ({ ranking, rank, formatPercentage }) => {
  return (
    <EntityCard className="paper-panel ranking-card p-2.5" withGradient={false}>
      <div className="flex items-center gap-2">
        {/* Rank */}
        <div className="flex flex-col items-center w-7 shrink-0">
          <span className="paper-rank text-sm font-bold tabular-nums text-foreground">{rank}</span>
        </div>

        {/* Team logo + name + record */}
        <CompactTeamLink ranking={ranking} rank={rank} formatPercentage={formatPercentage} />

        {/* Championship trophies */}
        {ranking.championships > 0 && (
          <div className="shrink-0 text-xs">
            <PlacementCount placement="champion" count={ranking.championships} />
          </div>
        )}

        {/* Power score - right-aligned */}
        <div className="flex flex-col items-end shrink-0 w-16">
          <span className="text-xs text-muted-foreground leading-tight">Power</span>
          <span
            className={cn(
              'text-base font-bold tabular-nums leading-tight',
              getPowerScoreColor(ranking.careerPowerScore)
            )}
          >
            {formatPowerScore(ranking.careerPowerScore)}
          </span>
        </div>
      </div>
    </EntityCard>
  );
};

// Detailed card - mirrors standings detailed design
const CareerDetailedCard: React.FC<{
  ranking: CareerRanking;
  rank: number;
  formatPercentage: (v: number) => string;
  gameWinPercentageColorClass: (pct: number) => string;
  wide: boolean;
}> = ({ ranking, rank, formatPercentage, gameWinPercentageColorClass, wide }) => {
  return (
    <EntityCard className="paper-panel ranking-card p-3" withGradient={false}>
      {/* Top row: Rank + championship trophies */}
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <span className="paper-rank text-lg font-bold whitespace-nowrap text-foreground">
            #{rank}
          </span>
        </div>
        {ranking.championships > 0 && (
          <div className="flex items-center gap-1 text-sm">
            <PlacementCount
              placement="champion"
              count={ranking.championships}
              sealClassName="size-5"
            />
            {ranking.runnerUps > 0 && (
              <PlacementCount placement="runner_up" count={ranking.runnerUps} className="ml-1" />
            )}
          </div>
        )}
        {ranking.championships === 0 && ranking.runnerUps > 0 && (
          <div className="text-sm">
            <PlacementCount placement="runner_up" count={ranking.runnerUps} />
          </div>
        )}
      </div>

      {/* Team row: logo + name + record */}
      <div className="flex items-center justify-between mb-2">
        <DetailedTeamLink ranking={ranking} rank={rank} />
        <span className="text-base font-bold tabular-nums text-foreground shrink-0">
          {ranking.careerMatchWins}-{ranking.careerMatchLosses}
        </span>
      </div>

      {/* Stats section: Power gauge left, 2x2 grid right */}
      <div className="flex items-center gap-3">
        {/* Power Score Gauge */}
        <div className="shrink-0">
          <PowerScoreGauge score={ranking.careerPowerScore} size="md" showLabel />
        </div>

        {/* 2x2 stat grid */}
        <DetailedStatGrid
          ranking={ranking}
          formatPercentage={formatPercentage}
          gameWinPercentageColorClass={gameWinPercentageColorClass}
          wide={wide}
        />
      </div>
    </EntityCard>
  );
};

const sortableFields: { id: string; label: React.ReactNode }[] = [
  {
    id: 'careerPowerScore',
    label: (
      <>
        <Bolt size={16} className="inline-block mr-1" />
        Power
      </>
    ),
  },
  { id: 'careerWinPercentage', label: 'Win %' },
  {
    id: 'careerSos',
    label: (
      <>
        <Scale size={15} className="inline-block mr-1" />
        SOS
      </>
    ),
  },
  { id: 'championships', label: 'Titles' },
];

/** Every column the table sorts by, in the table's order (cards on a tablet). */
const wideSortableFields: { id: string; label: React.ReactNode }[] = [
  sortableFields[0],
  { id: 'careerMatchWins', label: 'Record' },
  { id: 'careerWinPercentage', label: 'Win %' },
  { id: 'careerGameWins', label: 'Games' },
  { id: 'careerGameWinPercentage', label: 'GW %' },
  { id: 'careerPlayoffWins', label: 'Playoff' },
  { id: 'championships', label: 'Titles' },
  sortableFields[2],
];

const CareerRankingsMobileView: React.FC<CareerRankingsMobileViewProps> = ({
  rankings,
  sortOptions,
  onSortChange,
  wide = false,
}) => {
  const [detailedView, setDetailedView] = useState(() => {
    const saved = localStorage.getItem('careerRankingsDetailedView');
    return saved ? saved === 'true' : false;
  });

  const toggleViewMode = (value: string) => {
    if (!value) return;
    const isDetailed = value === 'detailed';
    setDetailedView(isDetailed);
    localStorage.setItem('careerRankingsDetailedView', String(isDetailed));
  };

  return (
    <div className="font-inter">
      {/* Controls row: Compact/Detailed toggle */}
      <div className="mb-2 flex items-center justify-end">
        <ToggleGroup
          type="single"
          value={detailedView ? 'detailed' : 'compact'}
          onValueChange={toggleViewMode}
          className="paper-toggle border border-border rounded-lg p-0.5"
        >
          <ToggleGroupItem
            value="compact"
            className={cn(
              'text-xs px-2.5 py-1 rounded-md transition-all',
              !detailedView
                ? 'bg-cornhole-navy text-white ring-2 ring-primary ring-offset-1 ring-offset-background'
                : 'text-muted-foreground hover:bg-accent'
            )}
          >
            Compact
          </ToggleGroupItem>
          <ToggleGroupItem
            value="detailed"
            className={cn(
              'text-xs px-2.5 py-1 rounded-md transition-all',
              detailedView
                ? 'bg-cornhole-navy text-white ring-2 ring-primary ring-offset-1 ring-offset-background'
                : 'text-muted-foreground hover:bg-accent'
            )}
          >
            Detailed
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* Sort pills: in the detailed view, and in both views on a tablet */}
      {(detailedView || wide) && (
        <div className="mb-2">
          <div className="overflow-x-auto pb-1.5 touch-pan-x -mx-1 px-1">
            <div className="flex space-x-2">
              {(wide ? wideSortableFields : sortableFields).map((field) => (
                <Button
                  key={field.id}
                  variant={sortOptions.field === field.id ? 'blueOrange' : 'outlinePainted'}
                  size="sm"
                  data-active={sortOptions.field === field.id}
                  onClick={() => onSortChange(field.id)}
                  className={cn(
                    'paper-button rounded-lg py-2 px-3 text-xs font-medium transition-all whitespace-nowrap min-h-[44px]',
                    sortOptions.field !== field.id &&
                      'bg-card hover:bg-accent/50 text-foreground border-border'
                  )}
                >
                  {field.label}
                  {sortOptions.field === field.id &&
                    (sortOptions.direction === 'asc' ? (
                      <ArrowUp className="ml-1 size-3" />
                    ) : (
                      <ArrowDown className="ml-1 size-3" />
                    ))}
                </Button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Rankings list */}
      <div className="space-y-1.5">
        {rankings.map((ranking, index) =>
          detailedView ? (
            <CareerDetailedCard
              key={ranking.teamId}
              ranking={ranking}
              rank={index + 1}
              formatPercentage={formatPercentage}
              gameWinPercentageColorClass={gameWinPercentageColorClass}
              wide={wide}
            />
          ) : (
            <CareerCompactCard
              key={ranking.teamId}
              ranking={ranking}
              rank={index + 1}
              formatPercentage={formatPercentage}
            />
          )
        )}
      </div>
    </div>
  );
};

export default React.memo(CareerRankingsMobileView);
