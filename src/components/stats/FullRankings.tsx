import { useTheme } from 'next-themes';
import React, { useMemo, useRef, useState } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import { useStandingsSortParam } from '@/hooks/stats/useStandingsSortParam';
import { useStandingsViewParam } from '@/hooks/stats/useStandingsViewParam';
import { useIsMobile } from '@/hooks/useMobile';
import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { cn } from '@/lib/utils';
import { Ranking } from '@/types';
import { sortRankings } from '@/utils/rankingUtils';
import { focusTeamRow } from '@/utils/standings/focusTeamRow';
import { hasNoGamesYet } from '@/utils/standings/noGamesYet';
import { teamRowShown } from '@/utils/standings/teamRowShown';

import { OffSeasonStandings } from './DivisionsWithoutGames';
import { STANDINGS_CONTENT_CLASSES, standingsCardClasses } from './fullRankingsStyles';
import RankingsTable from './RankingsTable';
import { StandingsCardHeader } from './StandingsCardHeader';

interface FullRankingsProps {
  rankings: Ranking[];
  myTeamId?: string | null;
}

/** The table itself, behind the collapse. Kept apart so the card's tree stays shallow. */
const StandingsBody: React.FC<{
  isMobile: boolean;
  rankings: Ranking[];
  myTeamId?: string | null;
  view: 'division' | 'all';
  onViewChange: (view: 'division' | 'all') => void;
  noGamesYet: boolean;
}> = ({ isMobile, rankings, myTeamId, view, onViewChange, noGamesYet }) => (
  <CollapsibleContent>
    <CardContent className={cn(isMobile ? 'p-1 pt-2' : 'p-2 sm:p-4', STANDINGS_CONTENT_CLASSES)}>
      {/* No division has a game: one ruled block, not an empty box per division. */}
      {noGamesYet ? (
        <OffSeasonStandings rankings={rankings} />
      ) : (
        <RankingsTable
          rankings={rankings}
          showUnified={view === 'all'}
          myTeamId={myTeamId}
          view={view}
          onViewChange={onViewChange}
        />
      )}
    </CardContent>
  </CollapsibleContent>
);

const FullRankings: React.FC<FullRankingsProps> = ({ rankings, myTeamId }) => {
  // In the address, so the whole-league table can be linked to. UX audit X-14.
  const [view, setView] = useStandingsViewParam();
  // Off-season: no division has a game, so Division/All changes nothing and
  // the toggle hides. The body shows one ruled "no games yet" block.
  const noGamesYet = hasNoGamesYet(rankings);
  const shownView = noGamesYet ? 'division' : view;
  const [isOpen, setIsOpen] = useState(true); // Start uncollapsed
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const isMobile = useIsMobile();
  const [sortOptions] = useStandingsSortParam();
  const scrollBehavior = useScrollBehavior();
  const cardRef = useRef<HTMLDivElement>(null);

  // Sort rankings by power score for the unified view using the shared sorter so
  // tiebreakers (division tier, then win %, then name) are applied consistently.
  const sortedRankings = useMemo(
    () => (shownView === 'all' ? sortRankings(rankings, 'powerScore', 'desc') : rankings),
    [rankings, shownView]
  );

  const findMyTeam = () =>
    focusTeamRow(cardRef.current?.querySelector('[data-my-team="true"]'), scrollBehavior);

  return (
    // Always open where there is no strip, and so no button to open it with: on
    // a phone, and before the first game.
    <Collapsible
      ref={cardRef}
      open={isMobile || noGamesYet || isOpen}
      onOpenChange={setIsOpen}
      className="mb-4"
    >
      <Card
        className={cn(
          'border-t-2 shadow-lg hover:shadow-xl transition-shadow duration-300',
          ...standingsCardClasses({ isLight })
        )}
      >
        {/* The page title is right above, so this name is for screen readers:
            the division names below it are h3. */}
        <h2 className="sr-only">Current Standings</h2>
        {/* Before the first game nothing is ranked, so there is no strip. */}
        {!isMobile && !noGamesYet && (
          <StandingsCardHeader
            isOpen={isOpen}
            view={shownView}
            onViewChange={setView}
            sortOptions={sortOptions}
            onFindMyTeam={
              teamRowShown(rankings, myTeamId, shownView === 'all') ? findMyTeam : undefined
            }
          />
        )}
        <StandingsBody
          isMobile={isMobile}
          rankings={sortedRankings}
          myTeamId={myTeamId}
          view={shownView}
          onViewChange={setView}
          noGamesYet={noGamesYet}
        />
      </Card>
    </Collapsible>
  );
};

export default FullRankings;
