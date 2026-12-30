import React from 'react';
import { Link } from 'react-router';

import { LogoSquare } from '@/components/home/paperParts';
import { cn } from '@/lib/utils';
import type { Rivalry } from '@/utils/history/offseasonStories';
import type { TeamRef } from '@/utils/history/recordBook';

const INK = 'text-paper-ink dark:text-paper-cream';

const RivalrySide: React.FC<{ team: TeamRef; big: boolean }> = ({ team, big }) => (
  <span className="flex min-w-0 flex-col items-center gap-2 text-center">
    <LogoSquare
      team={team}
      className={big ? 'w-[min(5rem,25vw)] md:w-36' : 'w-[min(3.5rem,17.5vw)] md:w-20'}
    />
    <span
      className={cn(
        // Poster type for a team name: long names wrap, and break when they must.
        'paper-display text-balance [overflow-wrap:anywhere]',
        INK,
        big ? 'text-[min(5vw,20px)] md:text-[32px]' : 'text-[min(4.4vw,16px)] md:text-[20px]'
      )}
    >
      {team.teamName}
    </span>
  </span>
);

/** The ticket's lower line, under the tear. A tie decides nothing, so it stands apart. */
const TicketStub: React.FC<{ decisions: number; ties: number }> = ({ decisions, ties }) => (
  <span className={cn('paper-mono flex flex-wrap justify-between px-3 pb-3 text-xs', INK)}>
    <span>
      {decisions} decisions
      {ties > 0 && ` · ${ties} ${ties === 1 ? 'tie' : 'ties'}`}
    </span>{' '}
    <span>
      Compare <span aria-hidden="true">→</span>
    </span>
  </span>
);

/**
 * One rivalry as a ticket, on Insights and on Compare with no team chosen. The
 * whole ticket opens the two teams on Compare. Its printed words are its spoken
 * name, so there is no aria-label to keep in step.
 */
export const RivalryTicket: React.FC<{
  rivalry: Rivalry;
  big: boolean;
  as?: 'li' | 'div';
  onClick?: () => void;
}> = ({ rivalry, big, as: Frame = 'div', onClick }) => {
  const { first, second, firstWins, secondWins, ties } = rivalry;
  return (
    <Frame className={cn('paper-match relative p-[1.5px]', big && 'md:col-span-2')}>
      <Link
        to={`/compare?team1=${first.teamId}&team2=${second.teamId}`}
        onClick={onClick}
        className={cn(
          // The side padding is capped, so large text does not take it from the row.
          'block h-full bg-card px-[min(0.75rem,4vw)] pt-4 no-underline',
          'focus-visible:outline-2 focus-visible:outline-offset-[-5px] focus-visible:outline-paper-orange'
        )}
      >
        <span className="grid grid-cols-[1fr_auto_1fr] gap-[min(0.5rem,2.5vw)] md:gap-6">
          <RivalrySide team={first} big={big} />{' '}
          <span
            className={cn(
              'paper-display self-center tabular-nums',
              INK,
              big ? 'text-[72px] md:text-[168px]' : 'text-[56px] md:text-[80px]'
            )}
          >
            {firstWins}–{secondWins}
          </span>{' '}
          <RivalrySide team={second} big={big} />
        </span>{' '}
        <span className="paper-tear" />
        <TicketStub decisions={firstWins + secondWins} ties={ties} />
      </Link>
    </Frame>
  );
};
