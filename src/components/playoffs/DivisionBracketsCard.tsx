import { Plus, Trophy } from 'lucide-react';
import React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BRACKET_FORMATS, BRACKET_STATES } from '@/constants/brackets';
import { cn } from '@/lib/utils';
import { PlayoffBracket } from '@/types';
import { getDivisionSoftClasses } from '@/utils/colors/divisionColors';
import { bracketLog } from '@/utils/logger';

import { NO_BRACKETS_COPY } from './emptyBracketCopy';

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
   * bracket shown as live (the orange button). Left out, or false, an
   * unfinished bracket gets a plain "View Bracket": a past season's bracket
   * that was never marked complete is not live.
   */
  seasonInPlay?: boolean;
}

const getDivisionBorderColor = (division: string): string =>
  getDivisionSoftClasses(division).borderLeft;

const getDivisionTextColor = (division: string): string => getDivisionSoftClasses(division).text;

const getDivisionButtonClass = (division: string): string =>
  getDivisionSoftClasses(division).button;

// Shown once under a division's rows when any of them is Legacy.
const LEGACY_BRACKET_NOTE =
  'Legacy brackets were made with an older tool and cannot be drawn. Their results are saved.';

// Strictly false: a row with no flag keeps its button and gets no tag.
const isLegacyBracket = (bracket: Partial<PlayoffBracket>): boolean =>
  bracket.uses_brackets_manager === false;

interface BracketTitleProps {
  bracket: Partial<PlayoffBracket>;
  isLegacy: boolean;
}

/** Bracket name plus its Legacy tag. Split out to keep the row's JSX shallow. */
const BracketTitle: React.FC<BracketTitleProps> = ({ bracket, isLegacy }) => (
  // Wraps instead of cutting the name: a long name ("Competitive Spring
  // 2026") and a tag do not fit one phone line.
  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
    <span className="paper-bill-name font-medium text-sm text-foreground break-words min-w-0">
      {bracket.name}
    </span>
    {isLegacy && (
      <Badge variant="secondary" className="text-xs shrink-0">
        Legacy
      </Badge>
    )}
  </div>
);

interface BracketRowProps {
  bracket: Partial<PlayoffBracket>;
  division: string;
  onViewBracket?: (bracketId: string) => void;
  onDeleteBracket?: (id: string, name: string) => void;
  seasonInPlay: boolean;
}

/**
 * The View button's wording. Completed: final results. Unfinished and the
 * season is being played: live (orange). Unfinished in any other season: the
 * record may just be stale, so the button says nothing about play.
 */
const viewLabel = (isCompleted: boolean, isLive: boolean): string => {
  if (isCompleted) return 'View Final Results';
  return isLive ? 'View Live Bracket' : 'View Bracket';
};

/** One bracket inside a division card. Split out to keep the card's JSX shallow. */
const BracketRow: React.FC<BracketRowProps> = ({
  bracket,
  division,
  onViewBracket,
  onDeleteBracket,
  seasonInPlay,
}) => {
  const isCompleted = bracket.state === BRACKET_STATES.COMPLETED;
  const isLive = !isCompleted && seasonInPlay;
  // One value for the tag and the button: the viewer draws brackets-manager
  // brackets only.
  const isLegacy = isLegacyBracket(bracket);
  const showViewButton = Boolean(onViewBracket) && !isLegacy;
  // Double elimination is the form's default, so only another format is named.
  const showFormat = Boolean(bracket.format) && bracket.format !== BRACKET_FORMATS.DOUBLE;

  const handleViewBracket = () => {
    if (!bracket.id) return;
    bracketLog('View bracket clicked for ID:', bracket.id);
    onViewBracket?.(bracket.id);
  };

  return (
    <div className="paper-bill flex flex-col gap-2.5 py-2 border-b border-border/30 last:border-0 last:pb-0">
      <div className="flex flex-col gap-0.5 min-w-0">
        <BracketTitle bracket={bracket} isLegacy={isLegacy} />
        {showFormat && <span className="text-xs text-muted-foreground">{bracket.format}</span>}
      </div>

      {/* Action buttons. A legacy bracket has no View button; the division's
          footnote says why. */}
      {(showViewButton || onDeleteBracket) && (
        <div className="flex gap-2">
          {showViewButton && (
            <Button
              variant="painted"
              size="sm"
              // Paper: a square ink button; a live bracket is the orange one.
              className={cn('paper-button flex-1 text-xs h-8', getDivisionButtonClass(division))}
              data-active={isLive ? 'true' : undefined}
              onClick={handleViewBracket}
            >
              {viewLabel(isCompleted, isLive)}
            </Button>
          )}
          {onDeleteBracket && (
            <Button
              size="sm"
              variant="outline"
              className="text-xs h-8 text-destructive-text hover:text-destructive-text"
              onClick={() => bracket.id && onDeleteBracket(bracket.id, bracket.name ?? '')}
            >
              Delete
            </Button>
          )}
        </div>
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
              <BracketRow
                key={bracket.id}
                bracket={bracket}
                division={division}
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
