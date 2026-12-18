import React from 'react';

import { Match } from '@/types';
import type { MatchResult } from '@/utils/matchResult';

import { MatchCardScore } from './MatchCardScore';
import { MatchCardTeam } from './MatchCardTeam';

interface MatchCardTeamsRowProps {
  match: Match;
  team1Name: string;
  team2Name: string;
  isCompleted: boolean;
  winners: { team1: boolean; team2: boolean };
  /** Game wins of a finished match, only when they agree with the result. */
  games: MatchResult['games'];
  isAnimating: boolean;
}

/**
 * Logo — score — logo.
 *
 * A finished match shows games won, or "Final" when the game counts are
 * missing or do not agree with the recorded result (never a made-up 0–0). An
 * unplayed one shows the stored points, which are zero until somebody enters
 * a result.
 */
export const MatchCardTeamsRow: React.FC<MatchCardTeamsRowProps> = ({
  match,
  team1Name,
  team2Name,
  isCompleted,
  winners,
  games,
  isAnimating,
}) => (
  <div className="flex items-center justify-center gap-2">
    <MatchCardTeam
      teamId={match.team1Id}
      teamName={team1Name}
      logoUrl={match.team1Details?.image_url || ''}
      isWinner={winners.team1}
    />
    {isCompleted && !games ? (
      <span className="px-4 py-1.5 text-sm font-bold tracking-wider text-muted-foreground uppercase">
        Final
      </span>
    ) : (
      <MatchCardScore
        team1Score={(isCompleted ? games?.team1 : match.team1Score) || 0}
        team2Score={(isCompleted ? games?.team2 : match.team2Score) || 0}
        team1IsWinner={winners.team1}
        team2IsWinner={winners.team2}
        isAnimating={isAnimating}
      />
    )}
    <MatchCardTeam
      teamId={match.team2Id}
      teamName={team2Name}
      logoUrl={match.team2Details?.image_url || ''}
      isWinner={winners.team2}
    />
  </div>
);
