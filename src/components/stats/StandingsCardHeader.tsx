import { ChevronDown } from 'lucide-react';
import React from 'react';

import { CardHeader } from '@/components/ui/card';
import { CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

import { FindMyTeamButton } from './FindMyTeamButton';
import { STANDINGS_HEADER_CLASSES } from './fullRankingsStyles';
import { SORT_LABELS, sortDirectionWords } from './sortLabels';
import type { SortOptions } from './types';
import ViewToggle from './ViewToggle';

interface StandingsCardHeaderProps {
  isOpen: boolean;
  view: 'division' | 'all';
  onViewChange: (view: 'division' | 'all') => void;
  sortOptions: SortOptions;
  /** Scrolls to the member's own row. Left out when that row is not on screen. */
  onFindMyTeam?: () => void;
}

/** What orders the rows, in words. The column heads below change it. */
const RankedByLine: React.FC<{ sortOptions: SortOptions }> = ({ sortOptions }) => (
  <p className="text-base text-foreground">
    Ranked by <strong className="font-bold">{SORT_LABELS[sortOptions.field]}</strong>,{' '}
    {sortDirectionWords(sortOptions.field, sortOptions.direction)}
  </p>
);

/**
 * The one strip over the desktop tables: what they are ranked by, then the
 * controls. A plain container rather than the collapse trigger because it holds
 * focusable controls, and nesting those inside a button-role element violates
 * axe no-focusable-content. A phone has its own two lines (RankingsMobileView).
 */
export const StandingsCardHeader: React.FC<StandingsCardHeaderProps> = ({
  isOpen,
  view,
  onViewChange,
  sortOptions,
  onFindMyTeam,
}) => (
  <CardHeader className={cn('py-2 rounded-t-lg', STANDINGS_HEADER_CLASSES)}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <RankedByLine sortOptions={sortOptions} />
      <div className="flex items-center gap-2 ml-auto">
        {isOpen && onFindMyTeam && <FindMyTeamButton onFind={onFindMyTeam} />}
        {isOpen && <ViewToggle view={view} onViewChange={onViewChange} />}
        <CollapsibleTrigger
          aria-label={isOpen ? 'Collapse current standings' : 'Expand current standings'}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md p-1 hover:bg-muted/50 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown
            className={cn('size-5 transition-transform', isOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </CollapsibleTrigger>
      </div>
    </div>
  </CardHeader>
);
