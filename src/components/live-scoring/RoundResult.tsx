import React from 'react';

import type { CancellationResult } from '@/utils/liveScoring/scoring';

interface RoundResultProps {
  /** What the tapped scores come to, or null until both teams have a full answer. */
  net: CancellationResult | null;
  team1Name: string;
  team2Name: string;
}

/**
 * What the round comes to, beside Save Round, where the scorer looks before the
 * press. The box has one height, empty or full: two lines for a long name, so
 * nothing under it moves. It is spoken once, in full, apart from the line that
 * says where the round is (RoundStatusLine).
 */
export const RoundResult: React.FC<RoundResultProps> = ({ net, team1Name, team2Name }) => {
  const winnerName = net?.winner === 1 ? team1Name : team2Name;
  const spoken = net?.winner ? `${winnerName} plus ${net.net}` : 'Wash, no points';
  return (
    <div className="my-1.5 h-12 overflow-hidden">
      <p role="status" className="sr-only">
        {net && spoken}
      </p>
      <div aria-hidden="true" className="flex h-full items-center justify-center text-center">
        {net ? (
          <p
            className="flex min-w-0 items-center gap-2 text-lg font-bold leading-tight text-foreground"
            data-testid="net-preview"
          >
            {net.winner ? (
              <>
                <span className="line-clamp-2 min-w-0 [overflow-wrap:anywhere]">{winnerName}</span>{' '}
                <span className="shrink-0 text-2xl leading-none tabular-nums">+{net.net}</span>
              </>
            ) : (
              'Wash'
            )}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Finish both teams to see the result.</p>
        )}
      </div>
    </div>
  );
};
