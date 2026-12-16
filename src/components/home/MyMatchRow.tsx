import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { useCanScoreMatch } from '@/hooks/live-scoring/useCanScoreMatch';
import { getMatchDateKey } from '@/hooks/useMyNextMatch';
import { cn } from '@/lib/utils';
import { isMatchCompleted } from '@/utils/matchStatus';

import { matchDateParts } from './matchRowStyles';
import { MatchWithOpponent, TeamInfo } from './myMatchesTypes';

interface MatchRowProps {
  matchInfo: MatchWithOpponent;
  myTeam: TeamInfo;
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
// "W 2–1". The letter comes from the recorded winner, not from the game
// counts: an admin can record a result without game counts, and a match
// marked completed with no winner is a tie (docs/agents/LEAGUE_CONTEXT.md).
type Outcome = 'W' | 'L' | 'T';
const SPOKEN_OUTCOME: Record<Outcome, string> = { W: 'Win', L: 'Loss', T: 'Tie' };

const ResultBox = ({
  outcome,
  mine,
  theirs,
}: {
  outcome: Outcome;
  mine: number;
  theirs: number;
}) => {
  const letter = outcome;
  const spoken = SPOKEN_OUTCOME[outcome];
  return (
    <span
      className={cn(
        'paper-mono flex h-9 min-w-[76px] items-center justify-center border px-2 text-[13px] tabular-nums',
        letter === 'W'
          ? 'border-paper-ink bg-paper-ink text-paper-cream dark:border-paper-cream dark:bg-paper-cream dark:text-paper-ink'
          : 'border-paper-ink text-paper-ink dark:border-paper-cream dark:text-paper-cream'
      )}
    >
      <span aria-hidden="true">
        {letter} {mine}–{theirs}
      </span>
      <span className="sr-only">
        {spoken}, {mine} to {theirs}
      </span>
    </span>
  );
};

// The opponent: logo, then "vs" over the name. A long name wraps to two lines.
const OpponentCell = ({
  opponent,
  isCompleted,
}: {
  opponent: MatchWithOpponent['opponent'];
  isCompleted: boolean;
}) => (
  <div
    className={cn('flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2', isCompleted && FINAL_DIM)}
  >
    <div className="size-10 shrink-0 md:size-12">
      <TeamLogo
        imageUrl={opponent.logoUrl}
        teamName={opponent.name}
        size="fill"
        rounded
        decorative
        className="border border-paper-ink"
      />
    </div>
    <div className="flex min-w-0 flex-col gap-1">
      <span className="paper-mono text-[10px] leading-none">vs</span>
      <span className="paper-display line-clamp-2 break-words text-[20px] leading-none">
        {opponent.name}
      </span>
    </div>
  </div>
);

// One match as a printed fixture: [time stub | opponent | action]. The stub
// and the opponent are one link to the schedule; the action is a sibling, so
// links never nest.
export const MatchRow: React.FC<MatchRowProps> = ({ matchInfo, myTeam }) => {
  const { match, opponent } = matchInfo;

  const { canScore } = useCanScoreMatch({
    team1_id: match.team1Id ?? null,
    team2_id: match.team2Id ?? null,
    iscompleted: match.iscompleted,
    status: match.status,
  });

  const { formattedTime } = matchDateParts(match.date);

  // Determine if user's team won (for completed matches)
  const isTeam1 = match.team1Id === myTeam.id;
  const myTeamWins = (isTeam1 ? match.team1_game_wins : match.team2_game_wins) ?? 0;
  const opponentWins = (isTeam1 ? match.team2_game_wins : match.team1_game_wins) ?? 0;
  let outcome: Outcome = 'T';
  if (match.winnerId) outcome = match.winnerId === myTeam.id ? 'W' : 'L';
  // Decided per row, not per card: tonight's card can hold a final match next
  // to one still to play, and the final one shows its result, not Score.
  const isCompleted = isMatchCompleted(match);

  // The night the match is on, and the card itself. The row used to point at a
  // bare /schedule, which opens on whichever night the page guesses — for a
  // previous match, never the one the row is about. UX audit SC-04 / X-14.
  const dayKey = getMatchDateKey(match);
  const scheduleHref = dayKey ? `/schedule?date=${dayKey}#match-${match.id}` : '/schedule';

  return (
    <div className="flex min-h-16 border-t border-paper-ink text-paper-ink md:even:border-l dark:border-paper-cream/60 dark:text-paper-cream">
      <Link
        to={scheduleHref}
        className={cn(
          'flex min-w-0 flex-1 items-stretch no-underline',
          'hover:bg-paper-ink/5 dark:hover:bg-paper-cream/10',
          'focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
        )}
      >
        <TimeStub formattedTime={formattedTime} isCompleted={isCompleted} />
        <OpponentCell opponent={opponent} isCompleted={isCompleted} />
      </Link>

      {isCompleted ? (
        <div className="flex shrink-0 items-center pr-2.5">
          <ResultBox outcome={outcome} mine={myTeamWins} theirs={opponentWins} />
        </div>
      ) : (
        canScore && (
          <div className="flex shrink-0 items-center pr-2.5">
            <Link
              to={`/matches/${match.id}/live`}
              className={cn(
                'paper-mono flex min-h-11 min-w-[76px] items-center justify-center px-3 text-xs no-underline',
                'border border-paper-ink bg-paper-orange text-paper-ink hover:bg-[#f07a1f]',
                'shadow-[2px_2px_0_var(--color-paper-ink)] dark:shadow-[2px_2px_0_#000]',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
              )}
              aria-label={`Score ${myTeam.name} vs ${opponent.name} live`}
            >
              Score
            </Link>
          </div>
        )
      )}
    </div>
  );
};
