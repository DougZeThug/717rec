import { ArrowDown, Loader2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { useState } from 'react';

import BracketStatusLine from '@/components/playoffs/BracketStatusLine';
import BracketView from '@/components/playoffs/BracketView';
import ChampionDisplay from '@/components/playoffs/ChampionDisplay';
import { FinalStandings } from '@/components/playoffs/FinalStandings';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useBracketParticipants } from '@/hooks/brackets/useBracketParticipants';
import { useFinalStandings } from '@/hooks/brackets/useFinalStandings';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useScrollBehavior } from '@/hooks/usePrefersReducedMotion';
import { cn } from '@/lib/utils';
import { blueAmber } from '@/styles/design-system';
import { PlayoffBracket, Team } from '@/types/playoffTypes';
import { getDivisionSoftClasses } from '@/utils/colors/divisionColors';
import { formatBracketName } from '@/utils/playoffs/formatBracketName';

import BracketAdminToolbar from './admin/BracketAdminToolbar';
import EditBracketDialog from './admin/EditBracketDialog';
import RearrangeBracketDialog from './admin/RearrangeBracketDialog';
import { SeedingUpdateDialog } from './SeedingUpdateDialog';
import { TeamBracketPath } from './TeamBracketPath';

interface BracketDetailProps {
  pathTeamId?: string;
  bracketId: string;
  bracket: PlayoffBracket | null;
  teams: Team[];
  bracketLoading: boolean;
  onDeleteBracket?: (bracketId: string, bracketName: string) => void;
  /** The bracket's season is the one being played; decides live vs neutral. */
  seasonInPlay?: boolean;
  /** The page's realtime channel is open for this bracket. */
  liveUpdates?: boolean;
}

// Softer, league-standard tier accent for the bracket card top border
const getDivisionColorClass = (division: string) => getDivisionSoftClasses(division).borderTop;

/**
 * Jumps past the bracket to the standings below it. The heading takes the focus,
 * so a keyboard or screen reader carries on from there.
 */
const FinalStandingsJump: React.FC<{ headingId: string }> = ({ headingId }) => {
  const scrollBehavior = useScrollBehavior();

  const jump = () => {
    const heading = document.getElementById(headingId);
    heading?.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
    heading?.focus({ preventScroll: true });
  };

  return (
    // hit-area-44: a 44px tap area that adds no height to the status line.
    <button
      type="button"
      onClick={jump}
      className="hit-area-44 inline-flex shrink-0 items-center gap-1 text-xs font-medium text-foreground underline underline-offset-2"
    >
      Final standings
      <ArrowDown className="size-3" aria-hidden="true" />
    </button>
  );
};

// min-w-0 lets the title block shrink; without it the description row
// pushes the admin menu past the card's clipped right edge on a phone.
// The description wraps between its parts, and each part stays on one line.
// A bullet travels with the value after it, so a bullet can lead a line but
// never ends one. The status line sits first, above the name: it is the answer
// to "is this live?", so it is read before the bracket.
const BracketTitleBlock: React.FC<{
  bracket: PlayoffBracket;
  seasonInPlay: boolean;
  liveUpdates: boolean;
  /** The button that jumps to the final standings, when there are any. */
  standingsJump: React.ReactNode;
}> = ({ bracket, seasonInPlay, liveUpdates, standingsJump }) => (
  <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-x-4">
      <BracketStatusLine
        state={bracket.state}
        seasonInPlay={seasonInPlay}
        liveUpdates={liveUpdates}
      />
      {standingsJump}
    </div>
    <CardTitle
      className={cn('paper-title', blueAmber.text.heading, 'text-2xl font-bold tracking-tight')}
    >
      {formatBracketName(bracket.name ?? '')}
    </CardTitle>
    <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="whitespace-nowrap font-medium">{bracket.division} Division</span>
      <span className="inline-flex items-center gap-x-2 whitespace-nowrap">
        <span className="text-muted-foreground">•</span>
        <span>{bracket.format}</span>
      </span>
    </CardDescription>
  </div>
);

const BracketDetail: React.FC<BracketDetailProps> = ({
  bracketId,
  pathTeamId,
  bracket,
  teams,
  bracketLoading,
  onDeleteBracket,
  seasonInPlay = false,
  liveUpdates = false,
}) => {
  const { isAdminAccessGranted } = useAdminAccess();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const [seedingDialogOpen, setSeedingDialogOpen] = useState(false);
  const [rearrangeDialogOpen, setRearrangeDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  // Fetch current participants for seeding updates
  const { data: participants } = useBracketParticipants(bracketId);

  const isCompleted = bracket?.state === 'completed';
  const { data: standings } = useFinalStandings(bracketId, isCompleted);
  const target = 'drawing-' + bracketId;
  const standingsHeadingId = `final-standings-${bracketId}`;
  const hasStandings = isCompleted && (standings?.length ?? 0) > 0;

  // Early return if bracket is not loaded
  if (!bracket) {
    return (
      <Card className="mb-8">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        // paper-panel paper-bracket: one ink rule and no card on the paper
        // Playoffs page (paper.css).
        'paper-panel paper-bracket mb-8 overflow-hidden',
        'border-t-4',
        getDivisionColorClass(bracket.division || ''),
        isLight ? blueAmber.background.card : ''
      )}
      id={`bracket-${bracketId}`}
    >
      <CardHeader className="paper-panel-head bg-gradient-to-r from-transparent via-blue-50/30 to-amber-50/20 dark:from-transparent dark:via-gray-800/30 dark:to-gray-900/80">
        <div className="flex justify-between items-center gap-2">
          <BracketTitleBlock
            bracket={bracket}
            seasonInPlay={seasonInPlay}
            liveUpdates={liveUpdates}
            standingsJump={
              hasStandings && !bracketLoading ? (
                <FinalStandingsJump headingId={standingsHeadingId} />
              ) : null
            }
          />
          {isAdminAccessGranted && (
            <BracketAdminToolbar
              bracket={bracket}
              bracketId={bracketId}
              onRearrange={() => setRearrangeDialogOpen(true)}
              onUpdateSeeding={() => setSeedingDialogOpen(true)}
              onEdit={() => setEditDialogOpen(true)}
              onDeleteBracket={onDeleteBracket}
            />
          )}
        </div>
      </CardHeader>
      {/* The bracket viewer owns the sideways scrolling, and its swipe hint sits
          below it — a second scroller here only swallowed the gesture.
          BracketView keeps a tall box for the drawing. When the viewer leaves the
          drawing out, that box would be empty, so it takes its content's height. */}
      <CardContent className="p-0 has-[[data-drawing-left-out]]:[&>div]:min-h-0">
        {bracketLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            {pathTeamId && (
              <TeamBracketPath
                teamId={pathTeamId}
                bracket={bracket}
                teams={teams}
                target={target}
              />
            )}
            {pathTeamId && (
              <h3 id={target} tabIndex={-1} className="scroll-mt-20 px-3 pt-2 paper-mono text-xs">
                Full bracket
              </h3>
            )}
            <BracketView bracketId={bracketId} bracket={bracket} teams={teams || []} />

            <ChampionDisplay championId={bracket.champion} teams={teams} />

            {/* Last, so the bracket is on the first screen. */}
            <FinalStandings
              bracketId={bracketId}
              show={isCompleted}
              headingId={standingsHeadingId}
            />
          </>
        )}
      </CardContent>

      <SeedingUpdateDialog
        open={seedingDialogOpen}
        onOpenChange={setSeedingDialogOpen}
        bracketId={bracketId}
        bracketName={bracket.name ?? ''}
        currentParticipants={(participants || []).map((p) => ({ ...p, name: p.name ?? '' }))}
        bracketState={bracket.state || 'pending'}
        matches={bracket.matches}
      />

      <RearrangeBracketDialog
        open={rearrangeDialogOpen}
        onOpenChange={setRearrangeDialogOpen}
        bracketId={bracketId}
      />

      {/* Mounted only while open, so the form always starts from the bracket's
          current values. */}
      {editDialogOpen && (
        <EditBracketDialog open onOpenChange={setEditDialogOpen} bracket={bracket} />
      )}
    </Card>
  );
};

export default BracketDetail;
