import { useTheme } from 'next-themes';
import React, { useRef } from 'react';

import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { Ranking } from '@/types';
import { sortHistoryDivisions } from '@/utils/historyDivisionUtils';
import type { RankingSortField } from '@/utils/rankingUtils';
import { focusTeamRow } from '@/utils/standings/focusTeamRow';
import { hasNoGamesYet } from '@/utils/standings/noGamesYet';

import DivisionRankingsSection from './desktop/DivisionRankingsSection';
import { DivisionsWithoutGames } from './DivisionsWithoutGames';
import { FindMyTeamButton } from './FindMyTeamButton';
import { SortOptions } from './types';

// Split table display by division or unified table
interface RankingsDesktopViewProps {
  rankings: Ranking[];
  expandedTeam: string | null;
  toggleExpand: (teamId: string) => void;
  sortOptions: SortOptions;
  onSortChange: (field: RankingSortField) => void;
  showUnified?: boolean;
  /** The signed-in member's team: marked "Your team", with "Find my team". */
  myTeamId?: string | null;
}

const RankingsDesktopView: React.FC<RankingsDesktopViewProps> = ({
  rankings,
  expandedTeam,
  toggleExpand,
  sortOptions,
  onSortChange,
  showUnified = false,
  myTeamId,
}) => {
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const scrollBehavior = useScrollBehavior();
  const tablesRef = useRef<HTMLDivElement>(null);

  // Split into display divisions or display unified - using divisionName which now contains display_division
  const rankingsByDivision = showUnified
    ? { 'All Teams': rankings }
    : rankings.reduce(
        (acc, ranking) => {
          // Use divisionName which now contains the display_division value
          const displayDivision = ranking.divisionName || 'Unassigned';
          if (!acc[displayDivision]) acc[displayDivision] = [];
          acc[displayDivision].push(ranking);
          return acc;
        },
        {} as Record<string, Ranking[]>
      );

  // A division that has not played yet collapses into one ruled line below the
  // tables, instead of a big empty box of its own.
  const divisions = sortHistoryDivisions(Object.entries(rankingsByDivision));
  const waiting = divisions.filter(([, rows]) => hasNoGamesYet(rows));
  const played = divisions.filter(([, rows]) => !hasNoGamesYet(rows));
  // Only when the member's row is on screen: a division with no games yet
  // is one ruled line with no rows.
  const myRowShown =
    Boolean(myTeamId) && played.some(([, rows]) => rows.some((r) => r.teamId === myTeamId));

  return (
    <div className="font-inter" ref={tablesRef}>
      {myRowShown && (
        <div className="mb-3 flex justify-end">
          <FindMyTeamButton
            onFind={() =>
              focusTeamRow(
                tablesRef.current?.querySelector('[data-my-team="true"]'),
                scrollBehavior
              )
            }
          />
        </div>
      )}
      {played.map(([displayDivision, divisionRankings]) => (
        <DivisionRankingsSection
          key={displayDivision}
          divisionName={displayDivision}
          rankings={divisionRankings}
          allRankings={rankings}
          expandedTeam={expandedTeam}
          toggleExpand={toggleExpand}
          sortOptions={sortOptions}
          onSortChange={onSortChange}
          showUnified={showUnified}
          isLight={isLight}
          myTeamId={myTeamId}
        />
      ))}
      {waiting.length > 0 && (
        <DivisionsWithoutGames
          status="No games yet"
          className="mt-2 border-t"
          divisions={waiting.map(([name, rows]) => ({ name, teams: rows.length }))}
        />
      )}
    </div>
  );
};

export default RankingsDesktopView;
