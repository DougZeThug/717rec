import React from 'react';

import { cn } from '@/lib/utils';
import { MATCH_STATUS_LABELS, type MatchStatus } from '@/types/matchStatus';

import { UpsetTag } from '../UpsetTag';

// One pill per state. Keyed on the union minus `scheduled`, which shows no
// pill at all, so a new state fails the typecheck until it is given a colour.
// The `paper-tag-*` hooks set the paper-page look (src/styles/paper.css):
// Final is solid ink, Postponed is a yellow tag, Canceled is an outline.
const statusPillClasses: Record<Exclude<MatchStatus, 'scheduled'>, string> = {
  completed: 'bg-muted text-muted-foreground paper-tag-solid',
  postponed: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 paper-tag-alert',
  canceled: 'bg-destructive/10 text-destructive-text',
};

interface MatchCardStatusBadgeProps {
  status: MatchStatus;
  isUpsetResult: boolean;
}

/** The word at the top of a card. A scheduled match shows nothing. */
export const MatchCardStatusBadge: React.FC<MatchCardStatusBadgeProps> = ({
  status,
  isUpsetResult,
}) => {
  if (status === 'scheduled') return null;

  return (
    <div className="flex items-center justify-center gap-2 pt-1.5">
      <span
        className={cn(
          'paper-tag px-2.5 py-0.5 text-xs font-bold tracking-wider uppercase rounded-full',
          statusPillClasses[status]
        )}
      >
        {MATCH_STATUS_LABELS[status]}
      </span>
      {isUpsetResult && <UpsetTag />}
    </div>
  );
};
