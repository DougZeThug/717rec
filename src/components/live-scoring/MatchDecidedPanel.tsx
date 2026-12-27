import React from 'react';

import type { LiveGameDerived } from '@/hooks/live-scoring/useLiveMatch';
import type { LiveMatchBundle } from '@/services/liveScoring/LiveMatchService';
import { type TeamSide, winnerFirstScore } from '@/utils/liveScoring/matchRecap';

import { CompleteMatchDialog, type GameLine } from './CompleteMatchDialog';
import { ReopenGameButton } from './ReopenGameButton';
import { RoundLog } from './RoundLog';

interface MatchDecidedPanelProps {
  team1Name: string;
  team2Name: string;
  winnerName: string | null;
  winnerSide: TeamSide | null;
  gameWins: { team1: number; team2: number };
  gameLines: GameLine[];
  rounds: LiveMatchBundle['rounds'];
  playerNames: Record<string, string>;
  canScore: boolean;
  isAdmin: boolean;
  lastCompletedGame: LiveGameDerived | null;
  isFinalizing: boolean;
  finalizeError: Error | null;
  isReopeningGame: boolean;
  onFinalize: () => void;
  onReopenGame: (gameId: string) => void;
}

/**
 * A match that has been won on the scoreboard but not yet saved as official.
 * An admin confirms it here; the teams wait, and can still reopen the last game.
 * finalize_live_match enforces the admin rule, this only hides the button.
 */
export const MatchDecidedPanel: React.FC<MatchDecidedPanelProps> = ({
  team1Name,
  team2Name,
  winnerName,
  winnerSide,
  gameWins,
  gameLines,
  rounds,
  playerNames,
  canScore,
  isAdmin,
  lastCompletedGame,
  isFinalizing,
  finalizeError,
  isReopeningGame,
  onFinalize,
  onReopenGame,
}) => (
  <div className="space-y-3">
    <div className="rounded-lg border border-primary/50 bg-primary/10 p-4 text-center">
      <h2 className="text-base font-semibold">
        {winnerName} wins the match{' '}
        <span className="whitespace-nowrap">{winnerFirstScore(gameWins, winnerSide)}</span>
      </h2>
      <p className="text-xs text-muted-foreground">
        {isAdmin
          ? 'Check the games, then confirm the result. Standings count it after that.'
          : 'The games are saved. An admin must confirm this result before standings count it.'}
      </p>
    </div>
    {isAdmin && (
      <CompleteMatchDialog
        team1Name={team1Name}
        team2Name={team2Name}
        winnerName={winnerName ?? ''}
        score={winnerFirstScore(gameWins, winnerSide)}
        gameLines={gameLines}
        isFinalizing={isFinalizing}
        finalizeError={finalizeError}
        onConfirm={onFinalize}
      />
    )}
    {canScore && lastCompletedGame && (
      <ReopenGameButton
        gameNumber={lastCompletedGame.game.game_number}
        isPending={isReopeningGame}
        onReopen={() => onReopenGame(lastCompletedGame.game.id)}
      />
    )}
    <RoundLog
      rounds={rounds}
      team1Name={team1Name}
      team2Name={team2Name}
      playerNames={playerNames}
    />
  </div>
);
