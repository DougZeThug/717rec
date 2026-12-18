import { useTheme } from 'next-themes';
import React, { useMemo, useState } from 'react';

import { Card, CardContent } from '@/components/ui/card';
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible';
import { useStandingsViewParam } from '@/hooks/stats/useStandingsViewParam';
import { useIsMobile } from '@/hooks/useMobile';
import { cn } from '@/lib/utils';
import { Ranking } from '@/types';
import { sortRankings } from '@/utils/rankingUtils';
import { hasNoGamesYet } from '@/utils/standings/noGamesYet';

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
    <CardContent className={cn(isMobile ? 'p-1 pt-0.5' : 'p-2 sm:p-4', STANDINGS_CONTENT_CLASSES)}>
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

  // Sort rankings by power score for the unified view using the shared sorter so
  // tiebreakers (division tier, then win %, then name) are applied consistently.
  const sortedRankings = useMemo(
    () => (shownView === 'all' ? sortRankings(rankings, 'powerScore', 'desc') : rankings),
    [rankings, shownView]
  );

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className="mb-4">
      <Card
        className={cn(
          'border-t-2 shadow-lg hover:shadow-xl transition-shadow duration-300',
          ...standingsCardClasses({ isLight })
        )}
      >
        <StandingsCardHeader
          isMobile={isMobile}
          isOpen={isOpen}
          view={shownView}
          onViewChange={setView}
          showViewToggle={!noGamesYet}
        />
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
