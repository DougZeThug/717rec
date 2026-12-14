import { History } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';

/** Quiet paper look: a mono bar between two ink rules, with an arrow. */
const LeagueHistoryBar: React.FC = () => (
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

export default LeagueHistoryBar;
