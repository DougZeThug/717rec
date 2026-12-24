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
 * order), one ruled row each. Every row has the same two lines at every
 * width: season and finish, then division with the playoff record and a link to
 * the bracket when it can be drawn. A free wrap broke some rows and not others on a phone. Names
 * wrap, never truncate. A team with none gets one plain line. The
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
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-2"
          >
            <span className="wrap-break-word text-sm font-medium text-foreground">
              {finish.season_name}
            </span>
            <span className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap text-sm font-medium text-foreground">
              {seal && <PaperPlacementSeal placement={seal} className="size-4" />}
              {playoffFinishLabel(finish)}
            </span>
            <span className="wrap-break-word text-xs text-muted-foreground">
              {finish.division_name}
              {finish.wins !== undefined && ` · ${finish.wins}-${finish.losses}`}
            </span>
            {href && (
              <Link
                to={href}
                aria-label={`${finish.season_name} bracket`}
                className="hit-area-44 justify-self-end text-xs underline underline-offset-2 text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
              >
                Bracket
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
};

export default PlayoffHistoryList;
