import React from 'react';
import { Link } from 'react-router';

import { PaperPlacementSeal } from '@/components/badges/PaperBadge';
import { useTeamPlayoffBrackets } from '@/hooks/history/useTeamPlayoffBrackets';
import { playoffFinishLabel } from '@/utils/career/playoffFinishLabel';
import { sortRecentPlayoffFinishes } from '@/utils/career/sortRecentPlayoffFinishes';
import type { PlayoffFinish } from '@/utils/career/types';
import { findTeamSeasonBracketHref } from '@/utils/history/bracketLinks';

interface PlayoffHistoryListProps {
  teamId: string;
  finishes: readonly PlayoffFinish[];
}

/** A title or runner-up gets its small seal; any other place is words only. */
const finishSeal = (finish: PlayoffFinish): 'champion' | 'runner_up' | null => {
  if (finish.champion) return 'champion';
  if (finish.runner_up) return 'runner_up';
  return null;
};

/**
 * Every playoff finish the team has, newest season first (the established
 * order), one ruled line each: season, division, finish, and a link to the
 * bracket when it can be drawn. A team with none gets one plain line. The
 * Championships number above counts the same title flags this list reads.
 */
const PlayoffHistoryList: React.FC<PlayoffHistoryListProps> = ({ teamId, finishes }) => {
  // Mounted only inside the open Career section, so the read waits until then.
  const { data: brackets } = useTeamPlayoffBrackets(finishes.length > 0 ? teamId : undefined);

  if (finishes.length === 0) {
    return <p className="text-sm text-muted-foreground">No playoff finishes yet.</p>;
  }

  return (
    <ol className="divide-y divide-border border-y border-border">
      {sortRecentPlayoffFinishes(finishes).map((finish) => {
        const seal = finishSeal(finish);
        const href = findTeamSeasonBracketHref(brackets, finish.season_id);
        return (
          <li
            key={`${finish.season_id ?? finish.season_name}-${finish.division_name}-${finish.rank}`}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm"
          >
            <span className="min-w-0">
              <span className="font-medium text-foreground">{finish.season_name}</span>
              <span className="text-muted-foreground"> · {finish.division_name}</span>
            </span>
            <span className="flex items-center gap-3 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                {seal && <PaperPlacementSeal placement={seal} className="size-4" />}
                {playoffFinishLabel(finish)}
              </span>
              {href && (
                <Link
                  to={href}
                  aria-label={`${finish.season_name} bracket`}
                  className="hit-area-44 text-xs underline underline-offset-2 text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                >
                  Bracket
                </Link>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
};

export default PlayoffHistoryList;
