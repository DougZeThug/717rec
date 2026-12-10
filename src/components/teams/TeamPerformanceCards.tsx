import { Gauge, Trophy } from 'lucide-react';
import React from 'react';

import RankTrendIndicator from '@/components/stats/RankTrendIndicator';
import { PowerScoreDisplay } from '@/components/ui/PowerScoreDisplay';
import { cn } from '@/lib/utils';

interface TeamPerformanceCardsProps {
  /** null until the team has a completed match (v_team_details returns NULL
   *  when matches_played is 0). A tie counts as played. */
  powerScore: number | null;
  rank?: number;
  totalTeams?: number;
  rankChange?: number;
  wins: number;
  losses: number;
}

const TeamPerformanceCards: React.FC<TeamPerformanceCardsProps> = ({
  powerScore,
  rank,
  totalTeams,
  rankChange,
  wins,
  losses,
}) => {
  // Before the first completed match the score and rank mean nothing yet, so
  // both show a dash instead of a red "0.0" and an arbitrary place. The view
  // gives no score then. A team with only ties has played: it keeps both.
  const hasGames = powerScore !== null;
  const shownRank = hasGames ? rank : undefined;

  return (
    <div className="grid grid-cols-2 gap-3">
      {/* Power Score Card */}
      <div className="paper-panel rounded-xl border border-border bg-card p-3 flex flex-col items-center gap-1">
        <div className="paper-kicker flex items-center gap-1.5 text-xs text-muted-foreground font-medium uppercase tracking-wider">
          <Gauge className="size-3.5" />
          Power Score
        </div>
        {hasGames ? (
          <PowerScoreDisplay
            score={powerScore}
            source="v_team_details"
            display="gauge"
            size="sm"
            showLabel={false}
          />
        ) : (
          <span className="paper-num text-3xl font-bebas tracking-wide text-muted-foreground mt-1">
            <span aria-hidden="true">—</span>
            <span className="sr-only">No Power Score yet</span>
          </span>
        )}
        <span className="text-xs text-muted-foreground font-medium">
          {wins}-{losses} Record
        </span>
      </div>

      {/* Ranking Card */}
      <div className="paper-panel rounded-xl border border-border bg-card p-3 flex flex-col items-center gap-1">
        <div className="paper-kicker flex items-center gap-1.5 text-xs text-muted-foreground font-medium uppercase tracking-wider">
          <Trophy className="size-3.5" />
          Ranking
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span
            className={cn(
              'paper-num text-3xl font-bebas tracking-wide',
              shownRank && shownRank <= 3
                ? 'text-amber-700 dark:text-amber-400'
                : shownRank && shownRank <= 10
                  ? 'text-primary'
                  : 'text-foreground'
            )}
          >
            {shownRank ?? '—'}
          </span>
          {shownRank !== undefined && totalTeams && (
            <span className="paper-num text-lg text-muted-foreground font-bebas">
              / {totalTeams}
            </span>
          )}
        </div>
        {hasGames && rankChange !== undefined && (
          <div className="scale-90">
            <RankTrendIndicator rankChange={rankChange} />
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamPerformanceCards;
