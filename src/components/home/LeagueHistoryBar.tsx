import { ChevronRight, History } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { cn } from '@/lib/utils';

const LeagueHistoryBar: React.FC = () => {
  return (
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
};

export default LeagueHistoryBar;
