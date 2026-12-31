import NumberFlow from '@number-flow/react';
import React from 'react';

import { cn } from '@/lib/utils';
import type { TeamSide } from '@/utils/liveScoring/types';

interface GameScoreboardProps {
  gameNumber: number;
  team1Name: string;
  team2Name: string;
  totals: { team1: number; team2: number };
  leaderSide: TeamSide | null;
  rulesLabel: string;
  /** Takes the focus after a question about the rounds was overtaken. */
  ref?: React.Ref<HTMLDivElement>;
}

/** One team: the total over the name, or name and total in one row with large text. */
const SIDE =
  'min-w-0 flex-1 @max-[15rem]:flex @max-[15rem]:flex-row-reverse @max-[15rem]:items-center @max-[15rem]:justify-between @max-[15rem]:gap-3 @max-[15rem]:text-left';

const scoreClass = (isLeading: boolean) =>
  cn(
    'paper-live-number font-display text-5xl font-bold tabular-nums transition-colors',
    isLeading ? 'text-primary' : 'text-foreground'
  );

/**
 * A total whose digits roll when it changes. NumberFlow's digits are not real
 * text: a screen reader would read 24 as "2 4" and the text could not be
 * copied. So the animated digits are hidden from assistive tech and a plain
 * visually-hidden copy carries the real number.
 */
const ScoreTotal: React.FC<{ value: number; isLeading: boolean; testId: string }> = ({
  value,
  isLeading,
  testId,
}) => (
  <div className={scoreClass(isLeading)} data-testid={testId}>
    <NumberFlow value={value} aria-hidden="true" />
    <span className="sr-only">{value}</span>
  </div>
);

export const GameScoreboard: React.FC<GameScoreboardProps> = ({
  gameNumber,
  team1Name,
  team2Name,
  totals,
  leaderSide,
  rulesLabel,
  ref,
}) => (
  <div
    ref={ref}
    tabIndex={-1}
    role="group"
    aria-label={`Game ${gameNumber} score: ${team1Name} ${totals.team1}, ${team2Name} ${totals.team2}`}
    className="paper-live-card @container scroll-mt-24 rounded-lg border bg-card p-4 text-center focus:outline-2 focus:outline-solid focus:outline-offset-2 focus:outline-paper-ink dark:focus:outline-paper-cream"
  >
    <div className="paper-caps mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
      Game {gameNumber} · {rulesLabel}
    </div>
    <div className="flex items-start justify-center gap-3 sm:gap-6 @max-[15rem]:flex-col @max-[15rem]:items-stretch">
      {/* min-w-0: a flex item will not shrink below its content without it, so
          a long team name pushed both columns past the card edge. The name wraps and is
          never cut: two teams can start with the same words. With large text each team
          has its own row (the width counts in rem). */}
      <div className={cn(SIDE, 'text-right')}>
        <ScoreTotal value={totals.team1} isLeading={leaderSide === 1} testId="team1-total" />
        <div className="[overflow-wrap:anywhere] text-xs text-muted-foreground">{team1Name}</div>
      </div>
      <span className="self-start text-2xl leading-[3rem] text-muted-foreground @max-[15rem]:hidden">
        :
      </span>
      <div className={cn(SIDE, 'text-left')}>
        <ScoreTotal value={totals.team2} isLeading={leaderSide === 2} testId="team2-total" />
        <div className="[overflow-wrap:anywhere] text-xs text-muted-foreground">{team2Name}</div>
      </div>
    </div>
  </div>
);
