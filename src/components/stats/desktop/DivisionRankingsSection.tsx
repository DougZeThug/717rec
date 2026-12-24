import React, { useMemo } from 'react';

import { InlineEmptyState } from '@/components/ui/inline-empty-state';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAllTeamBadges } from '@/hooks/useTeamBadges';
import { cn } from '@/lib/utils';
import { Ranking } from '@/types';
import { debugLog } from '@/utils/logger';
import type { RankingSortField } from '@/utils/rankingUtils';
import { hasNoGamesYet } from '@/utils/standings/noGamesYet';
import { OVERALL_POWER_CHANGE, readsOverallPower } from '@/utils/standings/readsOverallPower';

import RankingTableRow from '../RankingTableRow';
import { SortableColumnHeader } from '../SortableColumnHeader';
import { SortOptions } from '../types';

interface DivisionRankingsSectionProps {
  divisionName: string;
  rankings: Ranking[];
  allRankings: Ranking[];
  expandedTeam: string | null;
  toggleExpand: (teamId: string) => void;
  sortOptions: SortOptions;
  onSortChange: (field: RankingSortField) => void;
  showUnified?: boolean;
  isLight: boolean;
  /** The signed-in member's team, marked "Your team". Never reorders. */
  myTeamId?: string | null;
}

interface DivisionTableHeaderProps {
  sortOptions: SortOptions;
  onSortChange: (field: RankingSortField) => void;
  showUnified: boolean;
  headerTextColor: string;
}

const DivisionTableHeader: React.FC<DivisionTableHeaderProps> = ({
  sortOptions,
  onSortChange,
  showUnified,
  headerTextColor,
}) => (
  <TableHeader className="paper-thead bg-muted/40 border-b border-border">
    <TableRow>
      {/* Not sortable: the number in this column IS the current sort
          position, so there is nothing of its own to sort by. The career
          rankings table has always treated "#" the same way. */}
      <TableHead className={cn('w-12 font-medium', headerTextColor)}>#</TableHead>
      <SortableColumnHeader
        field="teamName"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        align="left"
        className={cn('transition-colors', headerTextColor)}
      >
        Team
      </SortableColumnHeader>
      {showUnified && <TableHead className="font-medium text-foreground">Division</TableHead>}
      <SortableColumnHeader
        field="powerScore"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        className={cn('text-center', headerTextColor)}
      >
        Power
      </SortableColumnHeader>
      <SortableColumnHeader
        field="wins"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        className={cn('text-center', headerTextColor)}
      >
        W-L
      </SortableColumnHeader>
      <SortableColumnHeader
        field="winPercentage"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        className={cn('text-center', headerTextColor)}
      >
        Win %
      </SortableColumnHeader>
      <SortableColumnHeader
        field="gamesWon"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        className={cn('text-center hidden md:table-cell', headerTextColor)}
      >
        Games
      </SortableColumnHeader>
      <SortableColumnHeader
        field="gameWinPercentage"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        className={cn('text-center hidden lg:table-cell', headerTextColor)}
      >
        Game %
      </SortableColumnHeader>
      <SortableColumnHeader
        field="sos"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        className={cn('text-center', headerTextColor)}
      >
        SOS
      </SortableColumnHeader>
      <SortableColumnHeader
        field="streak"
        activeField={sortOptions.field}
        direction={sortOptions.direction}
        onSort={onSortChange}
        className={cn('text-center', headerTextColor)}
      >
        Streak
      </SortableColumnHeader>
      {/* One number in every view and sort, so the heading says which one. */}
      <TableHead className="text-center font-medium leading-tight text-foreground">
        {OVERALL_POWER_CHANGE}
      </TableHead>
    </TableRow>
  </TableHeader>
);

const DivisionRankingsSection: React.FC<DivisionRankingsSectionProps> = ({
  divisionName,
  rankings,
  allRankings,
  expandedTeam,
  toggleExpand,
  sortOptions,
  onSortChange,
  showUnified = false,
  isLight,
  myTeamId,
}) => {
  const { data: allBadges } = useAllTeamBadges();

  // Create a lookup map for badges by team_id
  const badgesByTeam = useMemo(() => {
    if (!allBadges) return new Map();
    const map = new Map<string, typeof allBadges>();
    for (const badge of allBadges) {
      const existing = map.get(badge.team_id) || [];
      existing.push(badge);
      map.set(badge.team_id, existing);
    }
    return map;
  }, [allBadges]);

  // Use the rankings as-is since divisionRank is already calculated correctly in RankingsTable.tsx
  const rankedDivisionTeams = rankings;
  // Before this division's first game every row reads 0-0: say so instead.
  const noGamesYet = hasNoGamesYet(rankings);

  // Add debug logging for each team's rank change
  React.useEffect(() => {
    // Log all teams' rank changes to help debugging
    debugLog(
      `Desktop ${divisionName} rankings trends:`,
      rankings.map((r) => ({
        team: r.teamName,
        rankChange: r.rankChange !== undefined ? r.rankChange : 'undefined',
        previousRank: r.previousRank !== undefined ? r.previousRank : 'undefined',
      }))
    );
  }, [divisionName, rankings]);

  const headerTextColor = 'text-foreground hover:text-foreground';

  return (
    <div className="mb-6 sm:mb-8">
      <h3
        className={cn(
          'paper-label mb-3 sm:mb-4 text-xl font-bebas tracking-widest',
          'pl-3 py-1',
          'border-l-4 border-primary',
          isLight ? 'text-gray-900' : 'text-white'
        )}
      >
        {divisionName}
      </h3>
      <div className="paper-panel overflow-auto rounded-lg border shadow-xs border-border dark:bg-muted/50">
        {noGamesYet ? (
          <InlineEmptyState message="No games yet" />
        ) : (
          <Table>
            <DivisionTableHeader
              sortOptions={sortOptions}
              onSortChange={onSortChange}
              showUnified={showUnified}
              headerTextColor={headerTextColor}
            />
            <TableBody
              className={isLight ? 'paper-flat bg-gradient-to-br from-white to-gray-50/50' : ''}
            >
              {rankedDivisionTeams.map((ranking, index) => {
                // Always use the global ranking index from allRankings, regardless of view mode
                const globalIndex = allRankings.findIndex((r) => r.teamId === ranking.teamId);

                return (
                  <RankingTableRow
                    key={ranking.teamId}
                    ranking={ranking}
                    index={globalIndex}
                    isExpanded={expandedTeam === ranking.teamId}
                    onToggleExpand={() => toggleExpand(ranking.teamId)}
                    showDivision={showUnified}
                    showRankChange={readsOverallPower(sortOptions, showUnified)}
                    rowIndex={index}
                    prefetchedBadges={badgesByTeam.get(ranking.teamId) || []}
                    isMyTeam={Boolean(myTeamId) && ranking.teamId === myTeamId}
                  />
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
};

export default DivisionRankingsSection;
