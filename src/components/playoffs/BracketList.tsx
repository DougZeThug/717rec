import { PlusCircle, Trophy } from 'lucide-react';
import React from 'react';

import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { PlayoffBracket } from '@/types';

import DivisionBracketsCard from './DivisionBracketsCard';
import DivisionProjectedSeeds from './DivisionProjectedSeeds';
import PlayoffArchive from './PlayoffArchive';

interface BracketListProps {
  divisions: string[];
  bracketsByDivision: Record<string, PlayoffBracket[]>;
  onCreateBracket?: () => void;
  onViewBracket: (id: string) => void;
  onDeleteBracket?: (id: string, name: string) => void;
  isLoading: boolean;
  /**
   * The season on screen. Feeds the projected seeds an empty division shows in
   * place of "No brackets yet". Pass `null` to leave that card as it was — the
   * views do that while a bracket is open, so nothing fetches behind it.
   */
  seasonId?: string | null;
  /** The season on screen is being played now (see `PlayoffPageData`). */
  seasonInPlay?: boolean;
  /**
   * No season chosen: show every season's brackets as the season-grouped
   * archive instead of division cards. Only the public view passes it; the
   * admin's cards keep Create and Delete.
   */
  archive?: { brackets: PlayoffBracket[]; inPlaySeasonIds: readonly string[] };
}

const BracketList: React.FC<BracketListProps> = ({
  divisions,
  bracketsByDivision,
  onCreateBracket,
  onViewBracket,
  onDeleteBracket,
  isLoading,
  seasonId = null,
  seasonInPlay = false,
  archive,
}) => {
  if (archive) {
    return (
      <PlayoffArchive
        brackets={archive.brackets}
        inPlaySeasonIds={archive.inPlaySeasonIds}
        isLoading={isLoading}
        onViewBracket={onViewBracket}
      />
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        {['bracket-skel-1', 'bracket-skel-2', 'bracket-skel-3'].map((sk) => (
          <Skeleton key={sk} className="h-40 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (divisions.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="No playoff brackets yet"
        description={
          onCreateBracket
            ? 'Get started by creating your first playoff bracket for the season.'
            : "Playoff brackets will appear here once they're created. Check back during playoff season!"
        }
        actions={
          onCreateBracket
            ? [
                {
                  label: 'Create First Bracket',
                  onClick: onCreateBracket,
                  variant: 'default',
                  icon: PlusCircle,
                },
              ]
            : []
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {divisions.map((division) => (
        <DivisionBracketsCard
          key={division}
          division={division}
          brackets={bracketsByDivision[division] || []}
          onViewBracket={onViewBracket}
          onCreateBracket={onCreateBracket}
          onDeleteBracket={onDeleteBracket}
          seasonInPlay={seasonInPlay}
          // An element, not a rendered tree: the card only renders it when the
          // division has no brackets, so the seeds hook — and the three queries
          // behind it — never mount for a division that already has one.
          emptyStateSlot={<DivisionProjectedSeeds division={division} seasonId={seasonId} />}
        />
      ))}
    </div>
  );
};

export default BracketList;
