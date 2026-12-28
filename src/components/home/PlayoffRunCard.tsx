import React from 'react';
import { Link } from 'react-router';

import { TeamLogo } from '@/components/shared/TeamLogo';
import { SectionError } from '@/components/ui/SectionError';
import { type PlayoffRunState, usePlayoffRun } from '@/hooks/playoffs/usePlayoffRun';
import { cn } from '@/lib/utils';
import { playoffBracketHref } from '@/utils/history/bracketLinks';
import { formatOrdinal } from '@/utils/percentileUtils';
import { formatBracketName } from '@/utils/playoffs/formatBracketName';

import type { TeamInfo } from './myMatchesTypes';
import MyNextMatchSkeleton from './MyNextMatchSkeleton';
import PaperSection from './PaperSection';

/** The words for a run with no opponent to show. */
const runText = (
  state: Exclude<PlayoffRunState, { kind: 'assigned' }>,
  place: number | null
): string => {
  const placeText = place ? ` You finished ${formatOrdinal(place)}.` : '';
  switch (state.kind) {
    case 'waiting':
      return state.hadBye
        ? 'You have a bye. Your next opponent is not decided yet.'
        : 'Your next opponent is not decided yet.';
    case 'champion':
      return 'You won the bracket.';
    case 'eliminated':
      return `Your playoff run is over.${placeText}`;
    case 'notPosted':
      return 'The bracket is not posted yet.';
    case 'notIn':
      return 'Your team is not in a posted bracket.';
    case 'unknown':
      return 'The bracket does not show a next match for your team yet.';
  }
};

/** A match to play: its opponent, as on a league-night ticket. */
const NextOpponent: React.FC<{ run: Extract<PlayoffRunState, { kind: 'assigned' }> }> = ({
  run: { opponent, round, hadBye },
}) => (
  <div className="flex min-w-0 items-center gap-2.5 px-3 py-2">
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
      <span className="paper-mono text-[10px] leading-tight">
        <strong className="font-bold">{round} · </strong>vs
      </span>
      <span className="paper-display break-words text-[20px] leading-none">{opponent.name}</span>
      {/* The bracket stores no time or board, so the ticket prints none. */}
      <span className="text-[11px] leading-tight">
        {hadBye && 'You had a bye before this match. '}The bracket has no start time.
      </span>
    </div>
  </div>
);

/**
 * The Your matches slot during the playoffs. A season in its playoffs is not
 * the active season, so its matches are not in the league-night card: the
 * bracket says who is next. It never prints a time, a board or a result that
 * the bracket does not hold.
 */
const PlayoffRunCard: React.FC<{ team: TeamInfo; seasonId: string }> = ({ team, seasonId }) => {
  const { state, bracketId, bracketTitle, place, isError, retry } = usePlayoffRun(
    team.id,
    seasonId
  );
  if (isError) return <SectionError compact title="Your playoffs" onRetry={retry} />;
  if (!state) return <MyNextMatchSkeleton />;

  return (
    <PaperSection
      title="Your playoffs"
      meta={bracketTitle ? formatBracketName(bracketTitle) : undefined}
      action={{ to: '/schedule', label: 'Schedule' }}
    >
      <div className="border-t border-paper-ink text-paper-ink dark:border-paper-cream/60 dark:text-paper-cream">
        {state.kind === 'assigned' ? (
          <NextOpponent run={state} />
        ) : (
          <p className="px-3 pt-3 pb-1 text-sm">
            {state.kind === 'waiting' && <strong>{state.round}. </strong>}
            {runText(state, place)}
          </p>
        )}
        <div className="px-3 pt-1 pb-3">
          <Link
            to={bracketId ? playoffBracketHref(seasonId, bracketId) : '/playoffs'}
            className={cn(
              'paper-mono flex min-h-11 items-center justify-center border border-paper-ink px-3 text-xs no-underline md:w-fit',
              state.kind === 'assigned'
                ? 'bg-paper-orange text-paper-ink shadow-[2px_2px_0_var(--color-paper-ink)] hover:bg-[#f07a1f] dark:shadow-[2px_2px_0_#000]'
                : 'hover:bg-paper-ink/5 dark:border-paper-cream dark:hover:bg-paper-cream/10',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper-ink dark:focus-visible:outline-paper-cream'
            )}
          >
            {bracketId ? 'See your bracket' : 'See the playoffs'}
          </Link>
        </div>
      </div>
    </PaperSection>
  );
};

export default PlayoffRunCard;
