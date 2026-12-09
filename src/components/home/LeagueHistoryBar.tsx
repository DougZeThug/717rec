import { ChevronRight, History } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { useSeasonalTheme } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

/** Winter keeps the old rounded card. */
const WinterLeagueHistoryBar: React.FC = () => (
  <Link
    to="/history"
    className={cn(
      'group flex w-full min-h-14 items-center justify-between gap-3 px-4 py-3',
      'rounded-lg border bg-card text-foreground',
      'hover:bg-muted transition-colors duration-200',
      'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring'
    )}
  >
    <span className="flex items-center gap-3">
      <History className="size-5" aria-hidden="true" />
      <span className="font-semibold text-lg">League History</span>
    </span>
    <ChevronRight
      className="size-5 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5"
      aria-hidden="true"
    />
  </Link>
);

/** Quiet paper look: a mono bar between two ink rules, with an arrow. */
const PaperLeagueHistoryBar: React.FC = () => (
  <Link
    to="/history"
    className={cn(
      'paper-mono flex w-full min-h-14 items-center justify-between gap-3 px-5 text-sm',
      'border-y border-paper-ink text-paper-ink no-underline transition-colors',
      'dark:border-paper-cream dark:text-paper-cream',
      'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
      'focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
    )}
  >
    <span className="flex items-center gap-2.5">
      <History size={20} strokeWidth={1.8} aria-hidden="true" />
      League History
    </span>
    <span aria-hidden="true">→</span>
  </Link>
);

const LeagueHistoryBar: React.FC = () => {
  const { shouldApplyWinter } = useSeasonalTheme();
  return shouldApplyWinter ? <WinterLeagueHistoryBar /> : <PaperLeagueHistoryBar />;
};

export default LeagueHistoryBar;
