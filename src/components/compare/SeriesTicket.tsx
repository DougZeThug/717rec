import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { LogoSquare } from '@/components/home/paperParts';
import { DeferredForm } from '@/components/shared/DeferredForm';
import { createFormLoader } from '@/components/shared/formLoader';
import type { TeamComparisonData, TeamComparisonSide } from '@/hooks/useTeamComparison';
import { cn } from '@/lib/utils';
import { ALL_MATCHES, dropMatchesParams, MATCH_PARAM, MATCHES_PARAM } from '@/utils/compareLinks';
import { formatLastMeeting } from '@/utils/dateline';

// Loaded on the first press, so the page itself stays small.
const matchList = createFormLoader(() =>
  import('@/components/stats/OpponentHistoryModal').then((module) => module.OpponentHistoryModal)
);

type Series = NonNullable<TeamComparisonData['headToHead']>;

const INK = 'text-paper-ink dark:text-paper-cream';
/** Poster type for a team name: long names wrap, and break when they must. */
const NAME = cn('paper-display text-balance [overflow-wrap:anywhere]', INK);

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const seriesHeading = (name1: string, name2: string, { team1Wins, team2Wins }: Series) => {
  if (team1Wins === team2Wins) return 'Series tied';
  return `${team1Wins > team2Wins ? name1 : name2} leads the series`;
};

/** Back from a page opened in the match list returns focus to this button. */
const MATCHES_BUTTON_ID = 'compare-matches';

/**
 * A team's logo and name, one link to its page. Its wins are spoken here: the
 * printed score reads as one odd number.
 */
const Side: React.FC<{ team: TeamComparisonSide; wins?: number }> = ({ team, wins }) => (
  <div className="min-w-0 text-center">
    <Link
      to={`/teams/${team.id}`}
      className="group flex flex-col items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
    >
      <LogoSquare
        team={{ teamName: team.name, logoUrl: team.logoUrl }}
        // As wide as its third of the row allows, so a long score never touches it.
        className="w-full max-w-[min(5rem,25vw)] md:max-w-36"
      />
      <h3
        className={cn(
          NAME,
          'max-w-full text-[min(5vw,20px)] underline-offset-4 group-hover:underline md:text-[32px]'
        )}
      >
        {team.name}
      </h3>
    </Link>
    {wins !== undefined && <p className="sr-only">{count(wins, 'win', 'wins')}</p>}
  </div>
);

const SeriesFacts: React.FC<{
  series: Series;
  decided: number;
  buttonRef: React.Ref<HTMLButtonElement>;
  onShowMatches: () => void;
}> = ({ series, decided, buttonRef, onShowMatches }) => (
  <p className={cn('paper-mono flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs', INK)}>
    <button
      ref={buttonRef}
      type="button"
      id={MATCHES_BUTTON_ID}
      aria-haspopup="dialog"
      onClick={onShowMatches}
      className="hit-area-44 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
    >
      {count(decided, 'decided match', 'decided matches')}
    </button>{' '}
    <span>
      Games {series.gameWins1}–{series.gameWins2}
    </span>{' '}
    {series.lastMet && <span>Last met {formatLastMeeting(series.lastMet)}</span>}{' '}
    <span>Playoffs included.</span>
  </p>
);

interface SeriesTicketProps {
  team1: TeamComparisonSide;
  team2: TeamComparisonSide;
  /**
   * null: the record could not be read. Not the same as a first meeting: one
   * says the teams have never met, the other says we do not know.
   */
  series: Series | null;
}

/** The record between the two teams, printed like the rivalry tickets on Insights. */
export const SeriesTicket: React.FC<SeriesTicketProps> = ({ team1, team2, series }) => {
  // The button of the match list takes the focus back when the list closes. Kept
  // here, because focus can move while the list's code downloads.
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  // A link to the matches themselves ("See the 14 matches" on Insights): the
  // open list is part of the address until the reader closes it.
  const [searchParams, setSearchParams] = useSearchParams();
  const isLinked = searchParams.get(MATCHES_PARAM) === ALL_MATCHES;
  const linkedMatch = isLinked ? searchParams.get(MATCH_PARAM) : null;
  const closeMatches = () => {
    setIsOpen(false);
    if (!isLinked) return;
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        dropMatchesParams(params);
        return params;
      },
      { replace: true, preventScrollReset: true }
    );
  };
  const decided = series ? series.team1Wins + series.team2Wins : 0;
  const played = decided > 0 ? series : null;
  const heading = series ? 'No series yet' : 'Series not loaded';

  return (
    <section className="paper-match relative p-[1.5px]">
      <div className="bg-card px-[min(0.75rem,4vw)] pt-4 pb-3">
        <h2 className={cn(NAME, 'mb-4 text-center text-[min(7vw,28px)] md:mb-6 md:text-[40px]')}>
          {played ? seriesHeading(team1.name, team2.name, played) : heading}
        </h2>
        <div className="grid grid-cols-[1fr_auto_1fr] gap-[min(0.5rem,2.5vw)] md:gap-6">
          <Side team={team1} wins={played?.team1Wins} />
          <p
            aria-hidden={played ? true : undefined}
            className={cn(
              'paper-display self-center whitespace-nowrap text-[min(15vw,72px)] tabular-nums md:text-[128px]',
              INK
            )}
          >
            {played ? `${played.team1Wins}–${played.team2Wins}` : 'vs'}
          </p>
          <Side team={team2} wins={played?.team2Wins} />
        </div>
        <span className="paper-tear" />
        {played ? (
          <SeriesFacts
            series={played}
            decided={decided}
            buttonRef={setButton}
            onShowMatches={() => setIsOpen(true)}
          />
        ) : (
          <p className="text-center text-sm text-foreground">
            {series
              ? 'No decided matches between these teams yet.'
              : 'This record could not be loaded. It does not mean the teams have never played.'}
          </p>
        )}
      </div>
      {/* Without the button, two links still open the list. A series that could not be
          read: the list says so, with Try again. One match: it can be a tie, and the
          teams can have no decided match. */}
      {(button ? isOpen || isLinked : isLinked && (!series || linkedMatch)) && (
        <DeferredForm loader={matchList} name="match list" onDismiss={closeMatches}>
          {(OpponentHistoryModal) => (
            <OpponentHistoryModal
              isOpen
              onClose={closeMatches}
              opener={button}
              hasOwnAddress={isLinked}
              linkedMatch={linkedMatch}
              teamId={team1.id}
              teamName={team1.name}
              opponentId={team2.id}
              opponentName={team2.name}
            />
          )}
        </DeferredForm>
      )}
    </section>
  );
};
