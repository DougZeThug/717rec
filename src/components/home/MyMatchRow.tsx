import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { cn } from '@/lib/utils';
import { MATCH_STATUS_LABELS } from '@/types/matchStatus';
import {
  AWAITING_CONFIRMATION,
  formatGameWins,
  type LiveProgress,
} from '@/utils/liveScoring/liveProgress';
import {
  formatTeamMatchResult,
  readTeamMatchResult,
  type TeamMatchResult,
} from '@/utils/matchResult';
import { deriveMatchStatus, isMatchCompleted } from '@/utils/matchStatus';
import type { SeriesLine } from '@/utils/teamDetailsUtils/seriesLine';

import { matchDateParts } from './matchRowStyles';
import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';

interface MatchRowProps {
  matchInfo: MatchWithOpponent;
  myTeam: TeamInfo;
  /**
   * The all-time series with this opponent, for a match still to play. It
   * arrives after the row (one batched read for the whole card), so the row
   * never waits for it. Null: no line.
   */
  seriesLine?: SeriesLine | null;
  /** How far live scoring is with the match. Missing: nobody started it. */
  liveProgress?: LiveProgress;
  /** The time and the opponent link to the match on the Schedule. Off on the Schedule itself. */
  linked?: boolean;
}

// Final rows print faded. 65%, not less: ink on the light paper stays over
// 4.5:1 (about 5:1; 62% measured 4.55:1, too close with the paper grain).
const FINAL_DIM = 'opacity-[0.65]';

// The time stub: a perforated (dashed) edge on the right, like a ticket.
const TimeStub = ({
  formattedTime,
  isCompleted,
}: {
  formattedTime: string | null;
  isCompleted: boolean;
}) => {
  const [clock, meridiem] = formattedTime ? formattedTime.split(' ') : ['TBD', null];
  return (
    <div
      className={cn(
        'flex w-[68px] shrink-0 flex-col items-center justify-center gap-1 border-r border-dashed border-current py-1.5',
        isCompleted && FINAL_DIM
      )}
    >
      <span className="paper-display text-[30px] leading-[0.85]">{clock}</span>
      {(isCompleted || meridiem) && (
        <span className="paper-mono text-[10px] leading-none">
          {isCompleted ? 'Final' : meridiem}
        </span>
      )}
    </div>
  );
};

// The result from the member's side: W, L or T, then the game wins, as in
// "W 2–1", or "W · FINAL" when the game counts are missing or do not agree
// with the recorded result. The rules live in src/utils/matchResult.ts.
const BOX =
  'paper-mono flex h-9 min-w-[76px] items-center justify-center whitespace-nowrap border px-2 text-[13px] tabular-nums';

const ResultBox = ({ result }: { result: TeamMatchResult }) => {
  const { printed, spoken } = formatTeamMatchResult(result);
  return (
    <span
      className={cn(
        BOX,
        result.outcome === 'W'
          ? 'border-paper-ink bg-paper-ink text-paper-cream dark:border-paper-cream dark:bg-paper-cream dark:text-paper-ink'
          : 'border-paper-ink text-paper-ink dark:border-paper-cream dark:text-paper-cream'
      )}
    >
      <span aria-hidden="true">{printed}</span>
      <span className="sr-only">{spoken}</span>
    </span>
  );
};

// The printed series line. A browser may break a line after the en dash
// ("7–" on one line, "3." on the next), so the last word, the score, stays on
// one line. The text is unchanged.
const SeriesPrinted = ({ printed }: { printed: string }) => {
  const cut = printed.lastIndexOf(' ') + 1;
  return (
    <>
      {printed.slice(0, cut)}
      <span className="whitespace-nowrap">{printed.slice(cut)}</span>
    </>
  );
};

// The opponent: logo, then "vs" over the name. A long name wraps to two lines.
// Under the name, for a match still to play, the series line (when there is one).
const OpponentCell = ({
  opponent,
  isCompleted,
  seriesLine,
}: {
  opponent: MatchWithOpponent['opponent'];
  isCompleted: boolean;
  seriesLine?: SeriesLine | null;
}) => (
  <div
    className={cn('flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2', isCompleted && FINAL_DIM)}
  >
    <div className="size-10 shrink-0 md:size-12">
      <TeamLogo
        imageUrl={opponent.logoUrl}
        teamName={opponent.name}
        size="fill"
        decorative
        className="border border-paper-ink"
      />
    </div>
    <div className="flex min-w-0 flex-col gap-1">
      <span className="paper-mono text-[10px] leading-none">vs</span>
      <span className="paper-display line-clamp-2 break-words text-[20px] leading-none">
        {opponent.name}
      </span>
      {/* A sentence: readable mixed case, full ink (no fade on a match to play). */}
      {seriesLine && (
        <span data-testid="series-line" className="text-[11px] leading-tight">
          <span aria-hidden="true">
            <SeriesPrinted printed={seriesLine.printed} />
          </span>
          <span className="sr-only">{seriesLine.spoken}</span>
        </span>
      )}
    </div>
  </div>
);

// The end of the row: the result once final, "Canceled" or "Postponed" for a
// called-off match (never Score), else, for someone who may score it: Score,
// Resume once games are on record, or the games won once a side has won. Those
// games wait for an admin, so they never look like a final result.
const RowEnd = ({
  matchInfo: { match, opponent },
  myTeam,
  liveProgress,
}: Pick<MatchRowProps, 'matchInfo' | 'myTeam' | 'liveProgress'>) => {
  const { canScore } = useCanScoreMatch({
    team1_id: match.team1Id ?? null,
    team2_id: match.team2Id ?? null,
    iscompleted: match.iscompleted,
    status: match.status,
  });
  // The member's result. Null until the match is final.
  const result = readTeamMatchResult(match, myTeam.id);
  if (result) return <ResultBox result={result} />;

  const status = deriveMatchStatus(match);
  if (status !== 'scheduled') {
    return <span className={cn(BOX, 'border-current')}>{MATCH_STATUS_LABELS[status]}</span>;
  }
  if (!canScore) return null;

  const matchName = `${myTeam.name} vs ${opponent.name}`;
  if (liveProgress?.isDecided) {
    const games = formatGameWins(liveProgress, myTeam.id, opponent.id);
    return (
      <Link
        to={`/matches/${match.id}/live`}
        className={cn(
          'paper-mono flex min-h-11 w-[104px] flex-col items-center justify-center gap-1 border border-dashed border-current px-1 py-1.5 text-center no-underline',
          'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
        )}
        aria-label={`${games}, ${AWAITING_CONFIRMATION}. View games, ${matchName}`}
      >
        <span className="text-[13px] leading-none tabular-nums">{games}</span>
        <span className="text-[10px] leading-tight">{AWAITING_CONFIRMATION}</span>
      </Link>
    );
  }

  return (
    <Link
      to={`/matches/${match.id}/live`}
      className={cn(
        'paper-mono flex min-h-11 min-w-[76px] items-center justify-center px-3 text-xs no-underline',
        'border border-paper-ink bg-paper-orange text-paper-ink hover:bg-[#f07a1f]',
        'shadow-[2px_2px_0_var(--color-paper-ink)] dark:shadow-[2px_2px_0_#000]',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
      )}
      aria-label={liveProgress ? `Resume live scoring, ${matchName}` : `Score ${matchName} live`}
    >
      {liveProgress ? 'Resume' : 'Score'}
    </Link>
  );
};

// One match as a printed fixture: [time stub | opponent | action]. The stub
// and the opponent are one link to the schedule; the action is a sibling, so
// links never nest.
export const MatchRow: React.FC<MatchRowProps> = ({
  matchInfo,
  myTeam,
  seriesLine = null,
  liveProgress,
  linked = true,
}) => {
  const { match, opponent } = matchInfo;
  const { formattedTime } = matchDateParts(match.date);
  // Decided per row, not per card: tonight's card can hold a final match next
  // to one still to play, and the final one shows its result, not Score.
  const isCompleted = isMatchCompleted(match);

  // The night the match is on, and the card itself. The row used to point at a
  // bare /schedule, which opens on whichever night the page guesses — for a
  // previous match, never the one the row is about. UX audit SC-04 / X-14.
  const dayKey = getMatchDateKey(match);
  const scheduleHref = dayKey ? `/schedule?date=${dayKey}#match-${match.id}` : '/schedule';

  const stub = <TimeStub formattedTime={formattedTime} isCompleted={isCompleted} />;
  const cell = (
    <OpponentCell
      opponent={opponent}
      isCompleted={isCompleted}
      seriesLine={isCompleted ? null : seriesLine}
    />
  );

  return (
    <div className="flex min-h-16 border-t border-paper-ink text-paper-ink md:even:border-l dark:border-paper-cream/60 dark:text-paper-cream">
      {linked ? (
        <Link
          to={scheduleHref}
          className={cn(
            'flex min-w-0 flex-1 items-stretch no-underline',
            'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
            'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
          )}
        >
          {stub}
          {cell}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-stretch">
          {stub}
          {cell}
        </div>
      )}
      <div className="flex shrink-0 items-center pr-2.5 empty:hidden">
        <RowEnd matchInfo={matchInfo} myTeam={myTeam} liveProgress={liveProgress} />
      </div>
    </div>
  );
};
