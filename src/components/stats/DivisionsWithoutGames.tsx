import React from 'react';
import { Link } from 'react-router';

import { useLastChampions } from '@/components/history/useLastChampions';
import { LogoSquare, TeamPageLink } from '@/components/home/paperParts';
import SeasonNotice from '@/components/schedule/SeasonNotice';
import { useSeasonPhase } from '@/hooks/scheduling/useSeasonPhase';
import { cn } from '@/lib/utils';
import type { Ranking } from '@/types';
import { formatSpokenDay } from '@/utils/dateline';
import { sortHistoryDivisions } from '@/utils/historyDivisionUtils';
import { historySeasonHref } from '@/utils/historyLinks';

/** A division name and how many teams it has. */
interface DivisionCount {
  name: string;
  teams: number;
}

/** Count the teams in each division, in the league's division order. */
const countDivisions = (rankings: readonly Pick<Ranking, 'divisionName'>[]) => {
  const groups = new Map<string, Pick<Ranking, 'divisionName'>[]>();
  for (const row of rankings) {
    const name = row.divisionName || 'Unassigned';
    groups.set(name, [...(groups.get(name) ?? []), row]);
  }
  return sortHistoryDivisions([...groups.entries()]).map(([name, rows]): DivisionCount => ({
    name,
    teams: rows.length,
  }));
};

interface DivisionsWithoutGamesProps {
  /** The status line, e.g. "No games yet". */
  status: string;
  divisions: DivisionCount[];
  className?: string;
}

/**
 * Divisions that have not played yet, as one ruled block: a status line, then
 * one row of division names with team counts. It replaces a big "No games
 * yet" box per division. Nothing is ranked or scored here.
 */
export const DivisionsWithoutGames: React.FC<DivisionsWithoutGamesProps> = ({
  status,
  divisions,
  className,
}) => (
  <div
    data-testid="divisions-without-games"
    className={cn('paper-rule border-border py-2.5 text-foreground', className)}
  >
    <p className="text-xs text-muted-foreground">{status}</p>
    {/* Each name carries its dot on the left. The list sits 1.25rem to the
        left inside a clipped box, so a line that wraps does not start with a
        dot. */}
    <div className="mt-1.5 overflow-hidden">
      <ul className="paper-mono -ml-5 flex flex-wrap gap-y-1 text-sm">
        {divisions.map((division) => (
          <li key={division.name} className="relative whitespace-nowrap pl-5">
            <span aria-hidden="true" className="absolute left-1.5">
              ·
            </span>
            {division.name} <span className="tabular-nums">{division.teams}</span>
            <span className="sr-only"> teams</span>
          </li>
        ))}
      </ul>
    </div>
  </div>
);

/** A quiet link under the block, 44px tall, clear of the last champion's tap area. */
const BlockLink: React.FC<{ to: string; className?: string; children: React.ReactNode }> = ({
  to,
  className,
  children,
}) => (
  <Link
    to={to}
    className={cn(
      'paper-mono mt-2 inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-4 hover:no-underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring lg:mt-1',
      className
    )}
  >
    {children}
    <span aria-hidden="true">→</span>
  </Link>
);

/** The way to History, with Insights beside it on a phone (a wider header has the button). */
const BlockLinks: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
  <div className="flex flex-wrap justify-between gap-x-2">
    <BlockLink to={to}>{children}</BlockLink>
    <BlockLink to="/insights" className="md:hidden">
      Insights
    </BlockLink>
  </div>
);

/** Shorter on a phone, so the career table's first two teams fit on the first screen. */
const CHAMPION_ROW =
  'flex min-h-12 items-center gap-3 border-t border-border py-1 lg:min-h-16 lg:py-1.5';

/** The champions' own height, empty, so nothing below moves when they arrive. */
const ChampionsSpace: React.FC = () => (
  <div aria-hidden="true" data-testid="champions-space">
    <div className="mt-3 mb-2 h-5" />
    <div className="lg:grid lg:grid-cols-3 lg:gap-x-6">
      {[0, 1, 2].map((row) => (
        <div key={row} className={CHAMPION_ROW}>
          <div className="size-9 bg-muted lg:size-12" />
        </div>
      ))}
    </div>
    <div className="mt-2 min-h-11 lg:mt-1" />
  </div>
);

/** Last season's champions, then the way to its final standings and to Insights. */
const LastChampions: React.FC = () => {
  const { seasonId, seasonName, champions, underReview, isLoading } = useLastChampions();
  if (isLoading) return <ChampionsSpace />;
  // No champion, or a read that failed: History can still tell.
  if (!seasonId || champions.length + underReview.length === 0) {
    return <BlockLinks to="/history">Last season&apos;s champions</BlockLinks>;
  }
  return (
    <>
      <h3 className="mt-3 mb-2 text-sm font-semibold">{seasonName} champions</h3>
      <ul className="lg:grid lg:grid-cols-3 lg:gap-x-6">
        {champions.map((champion) => (
          <li key={champion.teamId} className={CHAMPION_ROW}>
            <LogoSquare team={champion} className="w-9 lg:w-12" />
            <div className="min-w-0">
              <p className="paper-mono text-xs">{champion.division}</p>
              <p className="paper-display text-[20px] leading-none [overflow-wrap:anywhere]">
                <TeamPageLink team={champion} />
              </p>
            </div>
          </li>
        ))}
      </ul>
      {underReview.map(({ teamId, label }) => (
        <p key={teamId} className="border-t border-border py-2 text-sm">
          {label}
        </p>
      ))}
      <BlockLinks to={historySeasonHref(seasonId)}>{seasonName} final standings</BlockLinks>
    </>
  );
};

/**
 * Current Standings before the first game of the season, in every division.
 * StatsContainer draws it only once the season phase has loaded or failed.
 */
export const OffSeasonStandings: React.FC<{ rankings: Ranking[] }> = ({ rankings }) => {
  const { phase, nextStart } = useSeasonPhase();

  if (phase === 'playoffs') {
    return <SeasonNotice as="h2" phase={phase} nextStart={null} nothingAhead />;
  }
  if (phase === 'between') {
    return (
      <section className="paper-rule mb-4 border-border pt-3 text-foreground">
        <h2 className="paper-display text-[28px] leading-none">Between seasons</h2>
        {nextStart && (
          <p className="mt-2 text-sm">The next season starts {formatSpokenDay(nextStart)}.</p>
        )}
        <LastChampions />
      </section>
    );
  }
  return (
    <>
      <h2 className="sr-only">Current Standings</h2>
      <DivisionsWithoutGames
        status="No games yet"
        divisions={countDivisions(rankings)}
        className="mb-4"
      />
    </>
  );
};
