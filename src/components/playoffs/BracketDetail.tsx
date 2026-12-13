import { Loader2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { useState } from 'react';

import BracketView from '@/components/playoffs/BracketView';
import ChampionDisplay from '@/components/playoffs/ChampionDisplay';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useBracketParticipants } from '@/hooks/brackets/useBracketParticipants';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { cn } from '@/lib/utils';
import { blueAmber } from '@/styles/design-system';
import { PlayoffBracket, Team } from '@/types/playoffTypes';
import { getDivisionSoftClasses } from '@/utils/colors/divisionColors';

import BracketAdminToolbar from './admin/BracketAdminToolbar';
import EditBracketDialog from './admin/EditBracketDialog';
import RearrangeBracketDialog from './admin/RearrangeBracketDialog';
import { SeedingUpdateDialog } from './SeedingUpdateDialog';

interface BracketDetailProps {
  bracketId: string;
  bracket: PlayoffBracket | null;
  teams: Team[];
  bracketLoading: boolean;
  onDeleteBracket?: (bracketId: string, bracketName: string) => void;
}

// Softer, league-standard tier accent for the bracket card top border
const getDivisionColorClass = (division: string) => getDivisionSoftClasses(division).borderTop;

// min-w-0 lets the title block shrink; without it the description row
// pushes the admin menu past the card's clipped right edge on a phone.
// The description wraps between its parts, and each part stays on one line.
// A bullet travels with the value after it, so a bullet can lead a line but
// never ends one.
const BracketTitleBlock: React.FC<{ bracket: PlayoffBracket }> = ({ bracket }) => (
  <div className="min-w-0">
    <CardTitle
      className={cn(
        'paper-title',
        blueAmber.text.heading,
        'text-2xl font-bold tracking-tight',
        'heading-winter'
      )}
    >
      {bracket.name}
    </CardTitle>
    <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="whitespace-nowrap font-medium">{bracket.division} Division</span>
      <span className="inline-flex items-center gap-x-2 whitespace-nowrap">
        <span className="text-muted-foreground">•</span>
        <span>{bracket.format}</span>
      </span>
      {bracket.state && (
        <span className="inline-flex items-center gap-x-2 whitespace-nowrap">
          <span className="text-muted-foreground">•</span>
          {/* paper-tag: a square mono tag on paper, like every other status tag. */}
          <span
            className={cn(
              'paper-tag px-2 py-0.5 rounded-full text-xs font-medium',
              bracket.state === 'pending'
                ? 'bg-muted text-muted-foreground'
                : bracket.state === 'in_progress'
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                  : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
            )}
          >
            {bracket.state === 'in_progress'
              ? 'Live'
              : bracket.state.charAt(0).toUpperCase() + bracket.state.slice(1)}
          </span>
        </span>
      )}
    </CardDescription>
  </div>
);

const BracketDetail: React.FC<BracketDetailProps> = ({
  bracketId,
  bracket,
  teams,
  bracketLoading,
  onDeleteBracket,
}) => {
  const { isAdminAccessGranted } = useAdminAccess();
  const { resolvedTheme } = useTheme();
  const isLight = resolvedTheme === 'light';
  const [seedingDialogOpen, setSeedingDialogOpen] = useState(false);
  const [rearrangeDialogOpen, setRearrangeDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  // Fetch current participants for seeding updates
  const { data: participants } = useBracketParticipants(bracketId);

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
        // Playoffs page (paper.css); winter keeps the card.
        'paper-panel paper-bracket mb-8 overflow-hidden',
        'border-t-4',
        getDivisionColorClass(bracket.division || ''),
        isLight ? blueAmber.background.card : ''
      )}
      id={`bracket-${bracketId}`}
    >
      <CardHeader className="paper-panel-head bg-gradient-to-r from-transparent via-blue-50/30 to-amber-50/20 dark:from-transparent dark:via-gray-800/30 dark:to-gray-900/80">
        <div className="flex justify-between items-center gap-2">
          <BracketTitleBlock bracket={bracket} />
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
          below it — a second scroller here only swallowed the gesture. */}
      <CardContent className="p-0">
        {bracketLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="size-8 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <BracketView bracketId={bracketId} bracket={bracket} teams={teams || []} />

            <ChampionDisplay championId={bracket.champion} teams={teams} />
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
