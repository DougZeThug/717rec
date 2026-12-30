import React, { useState } from 'react';
import { Link } from 'react-router';

import { PlacementCount } from '@/components/badges/PlacementCount';
import { TeamLogo } from '@/components/shared/TeamLogo';
import { EntityCard } from '@/components/ui/entity-card';
import { PowerScoreGauge } from '@/components/ui/power-score-gauge';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { CareerRanking } from '@/types/career';
import {
  countText,
  isInReview,
  type PlacedRanking,
  UNDER_REVIEW,
} from '@/utils/career/careerReview';
import { getPowerScoreColor, getSosColor } from '@/utils/colors';
import { getWinPercentageColor } from '@/utils/colors/winPercentageColors';
import { formatPowerScore } from '@/utils/powerScore/formatPowerScore';
import { toTeamSlug } from '@/utils/teamSlug';

import { RankedByControl } from '../RankedByControl';
import { CareerSortOptions } from './types';

interface CareerRankingsMobileViewProps {
  rows: PlacedRanking[];
  sortOptions: CareerSortOptions;
  onSortChange: (field: string) => void;
  /**
   * The cards stand in for the table on a window too narrow for it (a
   * tablet). They then show every column the table has (the playoff record
   * too) and offer a sort for each.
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
const logoLoading = (row: number): 'eager' | 'lazy' => (row > EAGER_LOGO_ROWS ? 'lazy' : 'eager');

// Same shades as the shared win % colours (4.5:1 or more on the paper).
const gameWinPercentageColorClass = (pct: number) => {
  const val = pct * 100;
  if (val >= 75) return 'text-green-800 dark:text-green-500';
  if (val >= 60) return 'text-blue-700 dark:text-blue-400';
  if (val >= 40) return 'text-orange-800 dark:text-orange-400';
  return 'text-red-700 dark:text-red-400';
};

/** Every column the table sorts by, in the table's order, as the cards name it. */
const SORT_LABELS: Record<string, string> = {
  careerPowerScore: 'Power',
  careerMatchWins: 'Wins',
  careerWinPercentage: 'Win %',
  careerGameWins: 'Games',
  careerGameWinPercentage: 'Game %',
  careerPlayoffWins: 'Playoff',
  championships: 'Titles',
  careerSos: 'SOS',
};
const TABLE_SORTS = Object.keys(SORT_LABELS);
/** The columns the phone's picker always offers. */
const PHONE_SORTS = ['careerPowerScore', 'careerWinPercentage', 'careerSos', 'championships'];

const INK = 'text-foreground';

/** How a card prints each column: the number, and its colour. */
const FIGURES: Record<string, (r: CareerRanking) => [value: React.ReactNode, className: string]> = {
  careerPowerScore: (r) => [
    formatPowerScore(r.careerPowerScore),
    getPowerScoreColor(r.careerPowerScore),
  ],
  careerMatchWins: (r) => [r.careerMatchWins, INK],
  careerWinPercentage: (r) => [
    formatPercentage(r.careerWinPercentage),
    getWinPercentageColor(r.careerWinPercentage),
  ],
  careerGameWins: (r) => [`${r.careerGameWins}-${r.careerGameLosses}`, INK],
  careerGameWinPercentage: (r) => [
    formatPercentage(r.careerGameWinPercentage),
    gameWinPercentageColorClass(r.careerGameWinPercentage),
  ],
  careerPlayoffWins: (r) => [
    r.careerPlayoffWins + r.careerPlayoffLosses > 0
      ? `${r.careerPlayoffWins}-${r.careerPlayoffLosses}`
      : '-',
    INK,
  ],
  championships: (r) => [countText(r, 'championships', r.championships), INK],
  careerSos: (r) => [r.careerSos.toFixed(3), getSosColor(r.careerSos)],
};

/** The number and its colour, or the words in its place while a corrected result leaves it open. */
const figureOf = (ranking: CareerRanking, field: string) =>
  isInReview(ranking, field) && !(field === 'championships' && ranking.championships > 0)
    ? { value: UNDER_REVIEW, className: 'text-xs font-normal text-muted-foreground' }
    : { value: FIGURES[field](ranking)[0], className: FIGURES[field](ranking)[1] };

const CompactRecord: React.FC<{ ranking: CareerRanking }> = ({ ranking }) => (
  <p className="text-xs text-muted-foreground tabular-nums">
    {isInReview(ranking, 'careerMatchWins') ? (
      'Record under review'
    ) : (
      <>
        <span className="font-bold">
          {ranking.careerMatchWins}-{ranking.careerMatchLosses}
        </span>
        <span className={cn('ml-1', getWinPercentageColor(ranking.careerWinPercentage))}>
          ({formatPercentage(ranking.careerWinPercentage)})
        </span>
      </>
    )}
  </p>
);

// Team logo, name and record, linked to the team page (compact card)
const CompactTeamLink: React.FC<{
  ranking: CareerRanking;
  row: number;
}> = ({ ranking, row }) => (
  <Link
    to={`/teams/${toTeamSlug(ranking.teamName)}`}
    className="flex items-center gap-2 flex-1 min-w-20 group"
    onClick={(e) => e.stopPropagation()}
  >
    <TeamLogo
      imageUrl={ranking.imageUrl || ranking.logoUrl}
      teamName={ranking.teamName}
      size="sm"
      className="shrink-0"
      decorative
      loading={logoLoading(row)}
    />
    <div className="min-w-0 flex-1">
      <h3 className="text-sm font-semibold leading-tight break-words text-foreground group-hover:text-primary transition-colors">
        {ranking.teamName}
      </h3>
      <CompactRecord ranking={ranking} />
    </div>
  </Link>
);

// Team logo and name, linked to the team page (detailed card)
const DetailedTeamLink: React.FC<{ ranking: CareerRanking; row: number }> = ({ ranking, row }) => (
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
      loading={logoLoading(row)}
    />
    <div className="min-w-0">
      <h3 className="font-semibold text-sm transition-colors truncate text-foreground group-hover:text-primary">
        {ranking.teamName}
      </h3>
    </div>
  </Link>
);

const TILES = ['careerWinPercentage', 'careerSos', 'careerGameWins', 'careerGameWinPercentage'];

const StatTile: React.FC<{ ranking: CareerRanking; field: string }> = ({ ranking, field }) => {
  const { value, className } = figureOf(ranking, field);
  return (
    <div className="paper-stat rounded-md bg-muted/50 px-2 py-1.5">
      <p className="text-xs text-muted-foreground leading-tight">{SORT_LABELS[field]}</p>
      <p className={cn('text-sm font-bold tabular-nums leading-tight', className)}>{value}</p>
    </div>
  );
};

// Win %, SOS, Games and Game % (detailed card); with `playoff`, that record too
const DetailedStatGrid: React.FC<{ ranking: CareerRanking; playoff: boolean; wide: boolean }> = ({
  ranking,
  playoff,
  wide,
}) => (
  <div
    className={cn(
      'grid gap-1.5 flex-1 min-w-0',
      // Two columns: a fifth tile takes the whole last line.
      wide ? 'grid-cols-5' : 'grid-cols-2 [&>:nth-child(5)]:col-span-2'
    )}
  >
    {(playoff ? [...TILES, 'careerPlayoffWins'] : TILES).map((field) => (
      <StatTile key={field} ranking={ranking} field={field} />
    ))}
  </div>
);

/** In the place of the seals while a corrected final leaves a title open. */
const OpenTitles = ({ ranking }: { ranking: CareerRanking }) => {
  const text = countText(ranking, 'championships', ranking.championships);
  return text === UNDER_REVIEW ? 'Titles under review' : `${text} titles`;
};

// Compact card - mirrors standings compact design
const CareerCompactCard: React.FC<{
  ranking: CareerRanking;
  /** Its number in the order. Null: its place is not certain now. */
  place: number | null;
  row: number;
  sortField: string;
}> = ({ ranking, place, row, sortField }) => {
  const { value, className } = figureOf(ranking, sortField);
  return (
    <EntityCard className="paper-panel ranking-card p-2.5" withGradient={false}>
      {/* flex-wrap: with large text the number drops under the name, not over it. */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Rank */}
        <div className="flex flex-col items-center w-7 shrink-0">
          <span className="paper-rank text-sm font-bold tabular-nums text-foreground">
            {place ?? '–'}
          </span>
        </div>

        {/* Team logo + name + record */}
        <CompactTeamLink ranking={ranking} row={row} />

        {/* Championship trophies; ranked by titles, the number on the right says it */}
        {ranking.championships > 0 && sortField !== 'championships' && (
          <div className="shrink-0 text-xs">
            {isInReview(ranking, 'championships') ? (
              <OpenTitles ranking={ranking} />
            ) : (
              <PlacementCount placement="champion" count={ranking.championships} />
            )}
          </div>
        )}

        {/* The number that orders the rows. min-w, not w: a long game record is wider. */}
        <div className="ml-auto flex flex-col items-end shrink-0 min-w-16">
          <span className="text-xs text-muted-foreground leading-tight">
            {SORT_LABELS[sortField]}
          </span>
          <span className={cn('text-base font-bold tabular-nums leading-tight', className)}>
            {value}
          </span>
        </div>
      </div>
    </EntityCard>
  );
};

// Detailed card - mirrors standings detailed design
const CareerDetailedCard: React.FC<{
  ranking: CareerRanking;
  place: number | null;
  row: number;
  playoff: boolean;
  wide: boolean;
}> = ({ ranking, place, row, playoff, wide }) => {
  return (
    <EntityCard className="paper-panel ranking-card p-3" withGradient={false}>
      {/* Top row: Rank + championship trophies */}
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <span className="paper-rank text-lg font-bold whitespace-nowrap text-foreground">
            {place === null ? '–' : `#${place}`}
          </span>
        </div>
        {isInReview(ranking, 'championships') && (
          <div className="text-xs text-muted-foreground">
            <OpenTitles ranking={ranking} />
          </div>
        )}
        {!isInReview(ranking, 'championships') && ranking.championships > 0 && (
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
        {!isInReview(ranking, 'championships') &&
          ranking.championships === 0 &&
          ranking.runnerUps > 0 && (
            <div className="text-sm">
              <PlacementCount placement="runner_up" count={ranking.runnerUps} />
            </div>
          )}
      </div>

      {/* Team row: logo + name + record */}
      <div className="flex items-center justify-between mb-2">
        <DetailedTeamLink ranking={ranking} row={row} />
        {isInReview(ranking, 'careerMatchWins') ? (
          <span className="shrink-0 text-xs text-muted-foreground">Record under review</span>
        ) : (
          <span className="text-base font-bold tabular-nums text-foreground shrink-0">
            {ranking.careerMatchWins}-{ranking.careerMatchLosses}
          </span>
        )}
      </div>

      {/* Stats section: Power gauge left, 2x2 grid right */}
      <div className="flex items-center gap-3">
        {/* Power Score Gauge */}
        <div className="shrink-0">
          {isInReview(ranking, 'careerPowerScore') ? (
            <p className="w-20 text-center text-xs text-muted-foreground">
              Power Score under review
            </p>
          ) : (
            <PowerScoreGauge score={ranking.careerPowerScore} size="md" showLabel />
          )}
        </div>

        {/* 2x2 stat grid */}
        <DetailedStatGrid ranking={ranking} playoff={playoff} wide={wide} />
      </div>
    </EntityCard>
  );
};

// Narrow side padding on a 360px phone, so both controls fit on one line.
const TOGGLE_ITEM = 'text-xs min-h-11 px-1 min-[375px]:px-2 py-1 rounded-md transition-all';

const CareerRankingsMobileView: React.FC<CareerRankingsMobileViewProps> = ({
  rows,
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

  const { field } = sortOptions;

  return (
    <div className="font-inter">
      {/* What the rows are ranked by, and Compact/Detailed. One line from 360px; a control
          that does not fit (320px, large text) drops under the other one. */}
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2">
        <RankedByControl
          fields={wide ? TABLE_SORTS : PHONE_SORTS}
          labels={SORT_LABELS}
          sortOptions={sortOptions}
          onSortChange={onSortChange}
          className="flex-wrap"
        />
        <ToggleGroup
          type="single"
          value={detailedView ? 'detailed' : 'compact'}
          onValueChange={toggleViewMode}
          className="paper-toggle flex-wrap border border-border rounded-lg p-0.5"
        >
          <ToggleGroupItem
            value="compact"
            className={cn(
              TOGGLE_ITEM,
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
              TOGGLE_ITEM,
              detailedView
                ? 'bg-cornhole-navy text-white ring-2 ring-primary ring-offset-1 ring-offset-background'
                : 'text-muted-foreground hover:bg-accent'
            )}
          >
            Detailed
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* Rankings list */}
      <div className="space-y-1.5">
        {rows.map(({ ranking, place }, index) =>
          detailedView ? (
            <CareerDetailedCard
              key={ranking.teamId}
              ranking={ranking}
              place={place}
              row={index + 1}
              playoff={wide || field === 'careerPlayoffWins'}
              wide={wide}
            />
          ) : (
            <CareerCompactCard
              key={ranking.teamId}
              ranking={ranking}
              place={place}
              row={index + 1}
              sortField={field}
            />
          )
        )}
      </div>
    </div>
  );
};

export default React.memo(CareerRankingsMobileView);
