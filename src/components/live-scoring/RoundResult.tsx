import React from 'react';

import { cn } from '@/lib/utils';
import type { CancellationResult } from '@/utils/liveScoring/scoring';

interface RoundResultProps {
  /** What the tapped scores come to, or null until both teams have a full answer. */
  net: CancellationResult | null;
  team1Name: string;
  team2Name: string;
}

interface WinnerLineProps extends React.ComponentProps<'p'> {
  name: string;
  points: number;
}

/** The winner's whole name and its points. The points go under a name with no room beside it. */
const WinnerLine: React.FC<WinnerLineProps> = ({ name, points, className, ...rest }) => (
  <p
    className={cn(
      'flex w-full min-w-0 flex-wrap items-center justify-center gap-x-2 text-lg font-bold leading-tight text-foreground',
      className
    )}
    {...rest}
  >
    <span className="max-w-max min-w-0 grow basis-[min-content] wrap-break-word">{name}</span>{' '}
    <span className="shrink-0 text-2xl leading-none tabular-nums">+{points}</span>
  </p>
);

/** One and two figures: the space the points take changes how the name wraps. */
const POINT_WIDTHS = [1, 10];

/**
 * What the round comes to, beside Save Round, where the scorer looks before the
 * press. Every result it can come to is drawn unseen in the same place, so the box
 * is always as tall as the tallest and nothing under it moves. It is spoken once,
 * in full, apart from the line that says where the round is (RoundStatusLine).
 */
export const RoundResult: React.FC<RoundResultProps> = ({ net, team1Name, team2Name }) => {
  const winnerName = net?.winner === 1 ? team1Name : team2Name;
  const spoken = net?.winner ? `${winnerName} plus ${net.net}` : 'Wash, no points';
  return (
    <div className="my-1.5">
      <p role="status" className="sr-only">
        {net && spoken}
      </p>
      <div
        aria-hidden="true"
        className="grid min-h-12 grid-cols-[minmax(0,1fr)] items-center text-center *:[grid-area:1/1]"
      >
        {[team1Name, team2Name].flatMap((name, team) =>
          POINT_WIDTHS.map((points) => (
            <WinnerLine
              key={`${team} ${points}`}
              name={name}
              points={points}
              className="invisible"
            />
          ))
        )}
        <p className={cn('text-sm text-muted-foreground', net && 'invisible')}>
          Finish both teams to see the result.
        </p>
        {net?.winner && <WinnerLine name={winnerName} points={net.net} data-testid="net-preview" />}
        {net && !net.winner && (
          <p className="text-lg font-bold leading-tight text-foreground" data-testid="net-preview">
            Wash
          </p>
        )}
      </div>
    </div>
  );
};
