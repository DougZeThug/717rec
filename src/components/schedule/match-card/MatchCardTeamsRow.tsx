import React from 'react';

import { Match } from '@/types';
import { AWAITING_CONFIRMATION, type LiveProgress } from '@/utils/liveScoring/liveProgress';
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
  /** Games won so far in live scoring. Pass it only for someone who may score the match. */
  liveScore?: LiveProgress;
}

type CardScoreProps = Omit<MatchCardTeamsRowProps, 'team1Name' | 'team2Name'>;

/** What stands between the two logos: the live games, "Final", the score or "vs". */
const CardScore: React.FC<CardScoreProps> = ({
  match,
  isCompleted,
  winners,
  games,
  isAnimating,
  liveScore,
}) => {
  if (liveScore) {
    return (
      // No winner colour: an admin has not confirmed this score. The width
      // makes the long line wrap, so the team names keep their room.
      <div className="flex max-w-24 shrink-0 flex-col items-center">
        <MatchCardScore
          team1Score={liveScore.gameWins[match.team1Id] ?? 0}
          team2Score={liveScore.gameWins[match.team2Id] ?? 0}
          team1IsWinner={false}
          team2IsWinner={false}
          isAnimating={isAnimating}
        />
        <span className="text-center text-xs leading-tight text-muted-foreground">
          {liveScore.isDecided ? AWAITING_CONFIRMATION : 'In play'}
        </span>
      </div>
    );
  }

  if (isCompleted && !games) {
    return (
      <span className="px-4 py-1.5 text-sm font-bold tracking-wider text-muted-foreground uppercase">
        Final
      </span>
    );
  }

  const score = games ?? { team1: match.team1Score || 0, team2: match.team2Score || 0 };
  // No official score yet. 0–0 would read as one, most of all beside "Watch live".
  if (!isCompleted && score.team1 === 0 && score.team2 === 0) {
    return <span className="px-4 py-1.5 text-lg font-bold text-muted-foreground">vs</span>;
  }

  return (
    <MatchCardScore
      team1Score={score.team1}
      team2Score={score.team2}
      team1IsWinner={winners.team1}
      team2IsWinner={winners.team2}
      isAnimating={isAnimating}
    />
  );
};

/**
 * Logo — score — logo.
 *
 * A finished match shows games won, or "Final" when the game counts are
 * missing or do not agree with the recorded result (never a made-up 0–0). An
 * open one shows the live games to someone who may score it. Else it shows
 * "vs", until somebody enters points.
 */
export const MatchCardTeamsRow: React.FC<MatchCardTeamsRowProps> = ({
  match,
  team1Name,
  team2Name,
  isCompleted,
  winners,
  games,
  isAnimating,
  liveScore,
}) => (
  <div className="flex items-center justify-center gap-2">
    <MatchCardTeam
      teamId={match.team1Id}
      teamName={team1Name}
      logoUrl={match.team1Details?.image_url || ''}
      isWinner={winners.team1}
    />
    <CardScore
      match={match}
      isCompleted={isCompleted}
      winners={winners}
      games={games}
      isAnimating={isAnimating}
      liveScore={liveScore}
    />
    <MatchCardTeam
      teamId={match.team2Id}
      teamName={team2Name}
      logoUrl={match.team2Details?.image_url || ''}
      isWinner={winners.team2}
    />
  </div>
);
