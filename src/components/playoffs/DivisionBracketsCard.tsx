import { Plus, Trophy } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { BRACKET_FORMATS } from '@/constants/brackets';
import { cn } from '@/lib/utils';
import { PlayoffBracket } from '@/types';
import { getDivisionSoftClasses } from '@/utils/colors/divisionColors';
import { bracketLog } from '@/utils/logger';
import { formatBracketName } from '@/utils/playoffs/formatBracketName';

import BracketRow from './BracketRow';
import { NO_BRACKETS_COPY } from './emptyBracketCopy';
import { bracketRowStatus } from './groupArchive';

interface DivisionBracketsCardProps {
  division: string;
  brackets: Array<Partial<PlayoffBracket>>;
  onViewBracket?: (bracketId: string) => void;
  onCreateBracket?: () => void;
  onDeleteBracket?: (id: string, name: string) => void;
  /**
   * What to show in place of the "no brackets yet" line when this division has
   * none. `BracketList` passes the projected seeds. Left out, the card keeps the
   * plain sentence, which is what the card's own tests render.
   */
  emptyStateSlot?: React.ReactNode;
  /**
   * The season on screen is being played now. Only then is an unfinished
   * bracket shown as in progress or upcoming (its way in is orange). Left out,
   * or false, an unfinished bracket reads "Not finished": a past season's
   * bracket that was never marked complete is not live.
   */
  seasonInPlay?: boolean;
}

const getDivisionBorderColor = (division: string): string =>
  getDivisionSoftClasses(division).borderLeft;

const getDivisionTextColor = (division: string): string => getDivisionSoftClasses(division).text;

// Shown once under a division's rows when any of them is Old format.
const LEGACY_BRACKET_NOTE =
  'Old format brackets were made with an older tool and cannot be drawn. Their results are saved.';

// Strictly false: a row with no flag keeps its button and gets no tag.
const isLegacyBracket = (bracket: Partial<PlayoffBracket>): boolean =>
  bracket.uses_brackets_manager === false;

interface DivisionBracketRowProps {
  bracket: Partial<PlayoffBracket>;
  onViewBracket?: (bracketId: string) => void;
  onDeleteBracket?: (id: string, name: string) => void;
  seasonInPlay: boolean;
}

/** One bracket inside a division card: the shared row, and the admin's Delete beside it. */
const DivisionBracketRow: React.FC<DivisionBracketRowProps> = ({
  bracket,
  onViewBracket,
  onDeleteBracket,
  seasonInPlay,
}) => {
  // Final, in progress, upcoming, not finished (an unfinished bracket in a
  // season not being played) or legacy (bracketStatus.ts, groupArchive.ts).
  const status = bracketRowStatus(bracket, seasonInPlay);
  // Double elimination is the form's default, so only another format is named.
  const showFormat = Boolean(bracket.format) && bracket.format !== BRACKET_FORMATS.DOUBLE;

  const handleViewBracket = () => {
    if (!bracket.id) return;
    bracketLog('View bracket clicked for ID:', bracket.id);
    onViewBracket?.(bracket.id);
  };

  return (
    <div className="paper-bill flex items-center gap-2 py-1 border-b border-border/30 last:border-0 last:pb-0">
      <BracketRow
        label={formatBracketName(bracket.name ?? 'Bracket')}
        detail={showFormat ? bracket.format : undefined}
        status={status}
        onOpen={handleViewBracket}
        className="min-w-0 flex-1 px-2"
      />
      {onDeleteBracket && (
        <Button
          size="sm"
          variant="outline"
          className="text-xs min-h-11 text-destructive-text hover:text-destructive-text"
          onClick={() => bracket.id && onDeleteBracket(bracket.id, bracket.name ?? '')}
        >
          Delete
        </Button>
      )}
    </div>
  );
};

const DivisionBracketsCard: React.FC<DivisionBracketsCardProps> = ({
  division,
  brackets,
  onCreateBracket,
  onViewBracket,
  onDeleteBracket,
  emptyStateSlot,
  seasonInPlay = false,
}) => {
  return (
    <div
      className={cn(
        // Paper hooks: a fight-card panel, one ink rule on top (src/styles/paper.css).
        'paper-panel paper-fight rounded-xl border-l-4 bg-card border border-border shadow-xs overflow-hidden',
        getDivisionBorderColor(division)
      )}
    >
      {/* Header */}
      <div className="paper-panel-head px-4 py-3 flex items-center gap-2.5 border-b border-border/50">
        <Trophy className={cn('size-5 shrink-0', getDivisionTextColor(division))} />
        <h3 className={cn('paper-title font-semibold text-base', getDivisionTextColor(division))}>
          {division} Division
        </h3>
        <span className="paper-caps ml-auto text-xs text-muted-foreground">
          {brackets.length
            ? `${brackets.length} bracket${brackets.length > 1 ? 's' : ''}`
            : 'No brackets'}
        </span>
      </div>

      {/* Content */}
      <div className="px-4 py-3">
        {brackets.length > 0 ? (
          <div className="space-y-3">
            {brackets.map((bracket) => (
              <DivisionBracketRow
                key={bracket.id}
                bracket={bracket}
                onViewBracket={onViewBracket}
                onDeleteBracket={onDeleteBracket}
                seasonInPlay={seasonInPlay}
              />
            ))}
            {brackets.some(isLegacyBracket) && (
              <p className="text-xs text-muted-foreground">{LEGACY_BRACKET_NOTE}</p>
            )}
            {/* A division can hold more than one bracket, so the control stays
                available once the first one exists. */}
            {onCreateBracket && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs w-full"
                onClick={() => {
                  bracketLog('Create bracket button clicked for division:', division);
                  onCreateBracket();
                }}
              >
                <Plus className="size-3.5" /> Create Bracket
              </Button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-5 text-center">
            <div
              className={cn(
                'size-10 rounded-full flex items-center justify-center mb-2.5',
                getDivisionSoftClasses(division).iconBg
              )}
            >
              <Trophy className={cn('size-5', getDivisionTextColor(division))} />
            </div>
            {emptyStateSlot ?? (
              <p className="text-sm text-muted-foreground mb-3">{NO_BRACKETS_COPY}</p>
            )}
            {onCreateBracket && (
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs"
                onClick={() => {
                  bracketLog('Create bracket button clicked for division:', division);
                  onCreateBracket();
                }}
              >
                <Plus className="size-3.5" /> Create Bracket
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default DivisionBracketsCard;
