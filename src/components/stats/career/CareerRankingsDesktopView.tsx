import React from 'react';
import { Link } from 'react-router';

import { PlacementCount } from '@/components/badges/PlacementCount';
import { TeamLogo } from '@/components/shared/TeamLogo';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import type { CareerFigure, CareerRanking } from '@/types/career';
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

import { SortableColumnHeader } from '../SortableColumnHeader';
import { CareerSortOptions } from './types';

interface CareerRankingsDesktopViewProps {
  rows: PlacedRanking[];
  sortOptions: CareerSortOptions;
  onSortChange: (field: string) => void;
}

const formatPercentage = (value: number) => `${(value * 100).toFixed(1)}%`;

const rankClasses = (rank: number | null) => {
  if (rank === null) return 'text-muted-foreground';
  if (rank === 1) return 'text-amber-700 dark:text-amber-400';
  if (rank <= 3) return 'text-primary-text';
  return 'text-muted-foreground';
};

/** In the place of a figure that a corrected result leaves open. Two lines in a narrow column. */
const HELD = (
  <span className="block whitespace-normal text-xs font-normal leading-tight text-muted-foreground">
    {UNDER_REVIEW}
  </span>
);

/** In the place of the title seals while one of the titles is open. */
const OpenTitles: React.FC<{ ranking: CareerRanking }> = ({ ranking }) => {
  const titles = countText(ranking, 'championships', ranking.championships);
  return titles === UNDER_REVIEW ? HELD : <>{titles} titles</>;
};

/** The seals of a team's titles and second places. */
const Places: React.FC<{ ranking: CareerRanking }> = ({ ranking }) => {
  const { championships, runnerUps } = ranking;
  const isTitleOpen = isInReview(ranking, 'championships');
  if (!isTitleOpen && championships + runnerUps === 0) {
    return <span className="text-muted-foreground">-</span>;
  }
  return (
    <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
      {isTitleOpen && <OpenTitles ranking={ranking} />}
      {!isTitleOpen && championships > 0 && (
        <PlacementCount placement="champion" count={championships} />
      )}
      {runnerUps > 0 && <PlacementCount placement="runner_up" count={runnerUps} />}
    </span>
  );
};

const headerCell = 'text-center px-1.5 whitespace-nowrap';

const CareerTableHeader: React.FC<
  Pick<CareerRankingsDesktopViewProps, 'sortOptions' | 'onSortChange'>
> = ({ sortOptions, onSortChange }) => (
  <TableHeader className="paper-thead">
    <TableRow>
      {/* Not sortable: the number in this column is the row's position
            under the current sort, not a value of its own. */}
      <TableHead className="w-10 text-center px-1.5">#</TableHead>
      <TableHead className="w-auto min-w-[150px] px-2">Team</TableHead>
      <SortableColumnHeader
        field="careerPowerScore"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[86px]')}
      >
        Power
      </SortableColumnHeader>
      <SortableColumnHeader
        field="careerMatchWins"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[88px]')}
      >
        Record
      </SortableColumnHeader>
      <SortableColumnHeader
        field="careerWinPercentage"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[74px]')}
      >
        Win %
      </SortableColumnHeader>
      <SortableColumnHeader
        field="careerGameWins"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[96px]')}
      >
        Games
      </SortableColumnHeader>
      <SortableColumnHeader
        field="careerGameWinPercentage"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[74px]')}
      >
        GW %
      </SortableColumnHeader>
      <SortableColumnHeader
        field="careerPlayoffWins"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[82px]')}
      >
        Playoff
      </SortableColumnHeader>
      <SortableColumnHeader
        field="championships"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[92px]')}
      >
        Titles
      </SortableColumnHeader>
      <SortableColumnHeader
        field="careerSos"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        icon="arrow"
        className={cn(headerCell, 'w-[76px]')}
      >
        SOS
      </SortableColumnHeader>
    </TableRow>
  </TableHeader>
);

const CareerRankingsDesktopView: React.FC<CareerRankingsDesktopViewProps> = ({
  rows,
  sortOptions,
  onSortChange,
}) => {
  return (
    <div className="overflow-x-auto">
      <Table className="w-full table-fixed">
        <CareerTableHeader sortOptions={sortOptions} onSortChange={onSortChange} />
        <TableBody>
          {rows.map(({ ranking, place }, index) => {
            const row = index + 1;
            const isHeld = (figure: CareerFigure) => isInReview(ranking, figure);
            return (
              <TableRow key={ranking.teamId} className="hover:bg-muted/50">
                <TableCell className={cn('text-center px-1.5 font-bold tabular-nums')}>
                  <span className={cn('paper-rank', rankClasses(place))}>{place ?? '–'}</span>
                </TableCell>
                <TableCell className="px-2">
                  <Link
                    to={`/teams/${toTeamSlug(ranking.teamName)}`}
                    className="flex items-center gap-2 min-w-0 group"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <TeamLogo
                      imageUrl={ranking.imageUrl || ranking.logoUrl}
                      teamName={ranking.teamName}
                      size="sm"
                      className="shrink-0"
                      // The first rows show at once; the rest load near the screen.
                      loading={row > 8 ? 'lazy' : 'eager'}
                      decorative
                    />
                    {/* At the table's narrowest (858px, Team column 150px) a long
                        name wraps to two lines instead of being cut to one. */}
                    <span className="min-w-0 font-medium line-clamp-2 [overflow-wrap:anywhere] group-hover:text-primary transition-colors">
                      {ranking.teamName}
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="text-center px-1.5">
                  {isHeld('careerPowerScore') ? (
                    HELD
                  ) : (
                    <span
                      className={cn(
                        'text-lg font-bold tabular-nums',
                        getPowerScoreColor(ranking.careerPowerScore)
                      )}
                    >
                      {formatPowerScore(ranking.careerPowerScore)}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-center px-1.5 tabular-nums font-semibold">
                  {isHeld('careerMatchWins')
                    ? HELD
                    : `${ranking.careerMatchWins}-${ranking.careerMatchLosses}`}
                </TableCell>
                <TableCell
                  className={cn(
                    'text-center px-1.5 tabular-nums',
                    getWinPercentageColor(ranking.careerWinPercentage)
                  )}
                >
                  {isHeld('careerWinPercentage')
                    ? HELD
                    : formatPercentage(ranking.careerWinPercentage)}
                </TableCell>
                <TableCell className="text-center px-1.5 tabular-nums text-muted-foreground">
                  {isHeld('careerGameWins')
                    ? HELD
                    : `${ranking.careerGameWins}-${ranking.careerGameLosses}`}
                </TableCell>
                <TableCell
                  className={cn(
                    'text-center px-1.5 tabular-nums',
                    getWinPercentageColor(ranking.careerGameWinPercentage)
                  )}
                >
                  {isHeld('careerGameWinPercentage')
                    ? HELD
                    : formatPercentage(ranking.careerGameWinPercentage)}
                </TableCell>
                <TableCell className="text-center px-1.5 tabular-nums text-muted-foreground">
                  {ranking.careerPlayoffWins > 0 || ranking.careerPlayoffLosses > 0
                    ? `${ranking.careerPlayoffWins}-${ranking.careerPlayoffLosses}`
                    : '-'}
                </TableCell>
                <TableCell className="text-center px-1.5 whitespace-nowrap text-sm tabular-nums">
                  <Places ranking={ranking} />
                </TableCell>
                <TableCell className="text-center px-1.5">
                  {isHeld('careerSos') ? (
                    HELD
                  ) : (
                    <span className={cn('font-mono tabular-nums', getSosColor(ranking.careerSos))}>
                      {ranking.careerSos.toFixed(3)}
                    </span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
};

export default CareerRankingsDesktopView;
