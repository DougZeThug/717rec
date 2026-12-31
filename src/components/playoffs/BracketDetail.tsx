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
import type { TeamPath } from '@/utils/playoffs/teamPath';

import BracketAdminToolbar from './admin/BracketAdminToolbar';
import EditBracketDialog from './admin/EditBracketDialog';
import RearrangeBracketDialog from './admin/RearrangeBracketDialog';
import ChampionLead from './ChampionLead';
import { SeedingUpdateDialog } from './SeedingUpdateDialog';
import ShowTeamPicker from './ShowTeamPicker';
import TeamPathList from './TeamPathList';

interface BracketDetailProps {
  bracketId: string;
  bracket: PlayoffBracket | null;
  teams: Team[];
  bracketLoading: boolean;
  onDeleteBracket?: (bracketId: string, bracketName: string) => void;
  /** The bracket's season is the one being played; decides live vs neutral. */
  seasonInPlay?: boolean;
  /** The page's realtime channel is open for this bracket. */
  liveUpdates?: boolean;
  /** One team's matches, for a link that is about that team. */
  teamPath?: TeamPath | null;
  /** The champion's matches. Null when they do not prove the stored champion. */
  championPath?: TeamPath | null;
  /** A finished bracket whose result nobody can name now. */
  isInReview?: boolean;
  /** The teams that the reader can choose on a finished bracket. */
  teamPaths?: TeamPath[];
  onShowTeam?: (teamId: string) => void;
}

// Softer, league-standard tier accent for the bracket card top border
const getDivisionColorClass = (division: string) => getDivisionSoftClasses(division).borderTop;

/**
 * Jumps down to a part of this page. The heading there takes the focus, so a
 * keyboard or screen reader carries on from it.
 */
const JumpTo: React.FC<{ headingId: string; children: string }> = ({ headingId, children }) => {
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
      {children}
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
  /** The buttons that jump to the parts of the page below, when there are any. */
  jumps: React.ReactNode;
  /** The champion leads the page: the bracket's own name steps back to a small line. */
  leadPath: TeamPath | null;
  isInReview: boolean;
}> = ({ bracket, seasonInPlay, liveUpdates, jumps, leadPath, isInReview }) => (
  <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-x-4">
      <BracketStatusLine
        state={bracket.state}
        seasonInPlay={seasonInPlay}
        liveUpdates={liveUpdates}
      />
      {jumps}
    </div>
    {leadPath ? (
      <ChampionLead path={leadPath} bracketName={formatBracketName(bracket.name ?? '')} />
    ) : (
      <>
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
      </>
    )}
    {isInReview && <p className="mt-2 font-medium">The result is under review.</p>}
  </div>
);

interface BracketLeadProps {
  isCompleted: boolean;
  teamPath: TeamPath | null;
  championPath: TeamPath | null;
  teamPaths: TeamPath[];
  onShowTeam?: (teamId: string) => void;
}

/** The matches of the team in the address, else of the champion, and the choice of a team. */
const BracketLead: React.FC<BracketLeadProps> = ({
  isCompleted,
  teamPath,
  championPath,
  teamPaths,
  onShowTeam,
}) => (
  <>
    {/* Above the matches, so it stays in place when another team has more of them. */}
    {isCompleted && onShowTeam && teamPaths.length > 0 && (
      <ShowTeamPicker
        teams={teamPaths}
        teamId={teamPath?.teamId ?? ''}
        noTeamLabel={championPath ? 'The champion' : 'Choose a team'}
        onShowTeam={onShowTeam}
      />
    )}
    {teamPath && <TeamPathList path={teamPath} />}
    {!teamPath && championPath && <TeamPathList path={championPath} title="Match by match" />}
  </>
);

/** One team's matches first, when there is a team to tell about, then the whole bracket. */
const BracketBody: React.FC<{
  bracketId: string;
  bracket: PlayoffBracket;
  teams: Team[];
  /** What stands above the drawing. The drawing then gets a heading of its own. */
  lead: React.ReactNode;
  showsChampion: boolean;
  drawingHeadingId: string;
  standingsHeadingId: string;
}> = ({ bracketId, bracket, teams, lead, showsChampion, drawingHeadingId, standingsHeadingId }) => (
  <>
    {lead && (
      <>
        {lead}
        <h3
          id={drawingHeadingId}
          tabIndex={-1}
          className="paper-title scroll-mt-4 px-4 text-xl font-bold sm:px-6"
        >
          Full bracket
        </h3>
      </>
    )}
    <BracketView bracketId={bracketId} bracket={bracket} teams={teams || []} />

    {showsChampion && <ChampionDisplay championId={bracket.champion} teams={teams} />}

    {/* Last: a button at the top jumps here. */}
    <FinalStandings
      bracketId={bracketId}
      show={bracket.state === 'completed'}
      headingId={standingsHeadingId}
    />
  </>
);

const BracketDetail: React.FC<BracketDetailProps> = ({
  bracketId,
  bracket,
  teams,
  bracketLoading,
  onDeleteBracket,
  seasonInPlay = false,
  liveUpdates = false,
  teamPath = null,
  championPath = null,
  isInReview = false,
  teamPaths = [],
  onShowTeam,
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
  const standingsHeadingId = `final-standings-${bracketId}`;
  const drawingHeadingId = `full-bracket-${bracketId}`;
  const hasStandings = isCompleted && (standings?.length ?? 0) > 0;
  const leadPath = teamPath ? null : championPath;
  const hasLead = isCompleted || teamPath !== null;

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
      <CardHeader className="paper-panel-head px-[min(1.5rem,7.5vw)] bg-gradient-to-r from-transparent via-blue-50/30 to-amber-50/20 dark:from-transparent dark:via-gray-800/30 dark:to-gray-900/80">
        <div className="flex justify-between items-center gap-2">
          <BracketTitleBlock
            bracket={bracket}
            seasonInPlay={seasonInPlay}
            liveUpdates={liveUpdates}
            jumps={
              bracketLoading ? null : (
                <>
                  {hasLead && <JumpTo headingId={drawingHeadingId}>Full bracket</JumpTo>}
                  {hasStandings && <JumpTo headingId={standingsHeadingId}>Final standings</JumpTo>}
                </>
              )
            }
            leadPath={leadPath}
            isInReview={isInReview}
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
          above it — a second scroller here only swallowed the gesture.
          BracketView keeps a tall box for the drawing. When the viewer leaves the
          drawing out, that box would be empty, so it takes its content's height. */}
      <CardContent className="p-0 has-[[data-drawing-left-out]]:[&>div]:min-h-0">
        {bracketLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        ) : (
          <BracketBody
            bracketId={bracketId}
            bracket={bracket}
            teams={teams}
            lead={
              hasLead && (
                <BracketLead
                  isCompleted={isCompleted}
                  teamPath={teamPath}
                  championPath={championPath}
                  teamPaths={teamPaths}
                  onShowTeam={onShowTeam}
                />
              )
            }
            // Not under a lead that names the champion already.
            showsChampion={!isInReview && !leadPath}
            drawingHeadingId={drawingHeadingId}
            standingsHeadingId={standingsHeadingId}
          />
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
