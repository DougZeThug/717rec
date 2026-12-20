import { m } from 'framer-motion';
import { ArrowDown, ArrowUp, Bolt, Scale } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useLazyRef } from '@/hooks/useLazyRef';
import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { useAllTeamBadges } from '@/hooks/useTeamBadges';
import { cn } from '@/lib/utils';
import { Ranking } from '@/types';
import { TeamBadgeEvent } from '@/types/badges';
import { sortHistoryDivisions } from '@/utils/historyDivisionUtils';
import { debugLog } from '@/utils/logger';
import type { RankingSortField } from '@/utils/rankingUtils';
import { focusTeamRow } from '@/utils/standings/focusTeamRow';
import { hasNoGamesYet } from '@/utils/standings/noGamesYet';

import { DivisionsWithoutGames } from './DivisionsWithoutGames';
import { FindMyTeamButton } from './FindMyTeamButton';
import LeagueLeaderboardCarousel from './LeagueLeaderboardCarousel';
import RankingCard from './RankingCard';
import { SortOptions } from './types';
import ViewToggle from './ViewToggle';

interface RankingsMobileViewProps {
  rankings: Ranking[];
  expandedTeam: string | null;
  toggleExpand: (teamId: string) => void;
  sortOptions: SortOptions;
  onSortChange: (field: RankingSortField) => void;
  showUnified?: boolean;
  myTeamId?: string | null;
  view?: 'division' | 'all';
  onViewChange?: (view: 'division' | 'all') => void;
}

const sortableFields: { id: RankingSortField; label: React.ReactNode }[] = [
  {
    id: 'powerScore',
    label: (
      <>
        <Bolt size={16} className="inline-block mr-1" />
        Power
      </>
    ),
  },
  { id: 'winPercentage', label: 'Win %' },
  {
    id: 'sos',
    label: (
      <>
        <Scale size={15} className="inline-block mr-1" />
        SOS
      </>
    ),
  },
  { id: 'wins', label: 'Wins' },
];

const RankingsMobileView: React.FC<RankingsMobileViewProps> = ({
  rankings,
  expandedTeam,
  toggleExpand,
  sortOptions,
  onSortChange,
  showUnified = false,
  myTeamId,
  view = 'division',
  onViewChange,
}) => {
  const scrollBehavior = useScrollBehavior();
  const { data: allBadges } = useAllTeamBadges();

  const badgesByTeam = useMemo(() => {
    if (!allBadges) return new Map<string, TeamBadgeEvent[]>();
    const map = new Map<string, TeamBadgeEvent[]>();
    for (const badge of allBadges) {
      const existing = map.get(badge.team_id) || [];
      existing.push(badge);
      map.set(badge.team_id, existing);
    }
    return map;
  }, [allBadges]);
  const [detailedView, setDetailedView] = useState(() => {
    const savedView = localStorage.getItem('rankingsDetailedView');
    return savedView ? savedView === 'true' : false;
  });
  const [highlightedTeamId] = useState<string | null>(null);
  const teamRefs = useLazyRef<Map<string, HTMLDivElement>>(() => new Map());

  useEffect(() => {
    debugLog(
      'Mobile rankings data with trends:',
      rankings.map((r) => ({
        team: r.teamName,
        rank: rankings.findIndex((sr) => sr.teamId === r.teamId) + 1,
        rankChange: r.rankChange,
        previousRank: r.previousRank,
      }))
    );

    const teamsWithChanges = rankings.filter(
      (r) => r.rankChange !== 0 && r.rankChange !== undefined
    );
    if (teamsWithChanges.length > 0) {
      debugLog(
        'Teams with non-zero rank changes:',
        teamsWithChanges.map((r) => ({
          team: r.teamName,
          rankChange: r.rankChange,
        }))
      );
    }
  }, [rankings]);

  const toggleViewMode = (value: string) => {
    if (!value) return;
    const isDetailed = value === 'detailed';
    setDetailedView(isDetailed);
    localStorage.setItem('rankingsDetailedView', String(isDetailed));
  };

  const rankingsByDivision = useMemo(
    () =>
      showUnified
        ? { 'All Teams': rankings }
        : rankings.reduce(
            (acc, ranking) => {
              const displayDivision = ranking.divisionName || 'Unassigned';
              if (!acc[displayDivision]) {
                acc[displayDivision] = [];
              }
              acc[displayDivision].push(ranking);
              return acc;
            },
            {} as Record<string, Ranking[]>
          ),
    [rankings, showUnified]
  );

  // Before the first game of the season no division has games: there is no
  // leader to show and nothing for the view, card or sort controls to change.
  const noGamesAnywhere = hasNoGamesYet(rankings);
  // A division that has not played yet collapses into one ruled line below the
  // others, instead of a big empty box of its own.
  const divisions = sortHistoryDivisions(Object.entries(rankingsByDivision));
  const waiting = divisions.filter(([, rows]) => hasNoGamesYet(rows));
  const played = divisions.filter(([, rows]) => !hasNoGamesYet(rows));
  // Only when the member's row is on screen: a division with no games yet is
  // one ruled line with no rows.
  const myRowShown =
    Boolean(myTeamId) && played.some(([, rows]) => rows.some((r) => r.teamId === myTeamId));

  return (
    <div className="font-inter">
      {!noGamesAnywhere && <LeagueLeaderboardCarousel rankings={rankings} />}

      {/* Controls row: ViewToggle + Compact/Detailed toggle */}
      {/* flex-wrap: at 320px the two toggles did not fit and "Detailed" was cut off. */}
      {!noGamesAnywhere && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          {onViewChange && <ViewToggle view={view} onViewChange={onViewChange} />}
          <ToggleGroup
            type="single"
            value={detailedView ? 'detailed' : 'compact'}
            onValueChange={toggleViewMode}
            className="paper-toggle border border-border rounded-lg p-0.5"
          >
            <ToggleGroupItem
              value="compact"
              className={cn(
                'text-xs min-h-11 min-w-11 px-2.5 py-1 rounded-md transition-[color,background-color,border-color,box-shadow]',
                !detailedView
                  ? 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-accent'
              )}
            >
              Compact
            </ToggleGroupItem>
            <ToggleGroupItem
              value="detailed"
              className={cn(
                'text-xs min-h-11 min-w-11 px-2.5 py-1 rounded-md transition-[color,background-color,border-color,box-shadow]',
                detailedView
                  ? 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:bg-accent'
              )}
            >
              Detailed
            </ToggleGroupItem>
          </ToggleGroup>
          {myRowShown && myTeamId && (
            <FindMyTeamButton
              onFind={() => focusTeamRow(teamRefs.current.get(myTeamId), scrollBehavior)}
            />
          )}
        </div>
      )}

      {/* Sort pills - only visible in detailed view */}
      {detailedView && !noGamesAnywhere && (
        <div className="mb-2">
          <div className="overflow-x-auto pb-1.5 touch-pan-x -mx-1 px-1">
            <div className="flex space-x-2">
              {sortableFields.map((field) => (
                <Button
                  key={field.id}
                  variant={sortOptions.field === field.id ? 'blueOrange' : 'outlinePainted'}
                  size="sm"
                  onClick={() => onSortChange(field.id)}
                  data-active={sortOptions.field === field.id}
                  className={cn(
                    'paper-button rounded-lg py-2 px-3 text-xs font-medium transition-[color,background-color,border-color,box-shadow,transform] whitespace-nowrap min-h-[44px]',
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

      <div className="space-y-2">
        {played.map(([displayDivision, divisionRankings]) => {
          return (
            <div key={displayDivision} className="space-y-1">
              {!showUnified && (
                <h3 className="paper-label text-lg font-medium flex items-center font-inter text-foreground border-l-4 border-primary pl-2">
                  {displayDivision}{' '}
                  <span className="ml-2 text-xs text-muted-foreground font-inter">
                    ({divisionRankings.length})
                  </span>
                </h3>
              )}
              <div className="space-y-1">
                {divisionRankings.map((ranking) => {
                  const globalIndex = rankings.findIndex((r) => r.teamId === ranking.teamId);
                  return (
                    <m.div
                      key={ranking.teamId}
                      ref={(el) => {
                        if (el) teamRefs.current.set(ranking.teamId, el);
                      }}
                      // layout: rows slide to their new place when the order
                      // changes or a card above opens. No entrance fade.
                      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                      layout
                      className={cn(
                        'transition-[opacity,transform,box-shadow] duration-300',
                        highlightedTeamId === ranking.teamId &&
                          'ring-2 ring-primary ring-offset-2 ring-offset-background rounded-lg animate-pulse'
                      )}
                    >
                      <RankingCard
                        ranking={ranking}
                        index={globalIndex}
                        expandedTeam={expandedTeam}
                        onToggleExpand={toggleExpand}
                        compactView={!detailedView}
                        showDivision={showUnified}
                        prefetchedBadges={badgesByTeam.get(ranking.teamId) || []}
                        isMyTeam={Boolean(myTeamId) && ranking.teamId === myTeamId}
                      />
                    </m.div>
                  );
                })}
              </div>
            </div>
          );
        })}
        {waiting.length > 0 && (
          <DivisionsWithoutGames
            status="No games yet"
            className="mt-2 border-t"
            divisions={waiting.map(([name, rows]) => ({ name, teams: rows.length }))}
          />
        )}
      </div>
    </div>
  );
};

export default React.memo(RankingsMobileView);
