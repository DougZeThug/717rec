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

/** A quiet link under the block, 44px tall. */
const BlockLink: React.FC<{ to: string; children: React.ReactNode }> = ({ to, children }) => (
  <Link
    to={to}
    className="paper-mono mt-1 inline-flex min-h-11 items-center gap-1 text-xs underline underline-offset-4 hover:no-underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
  >
    {children}
    <span aria-hidden="true">→</span>
  </Link>
);

const CHAMPION_ROW = 'flex min-h-16 items-center gap-3 border-t border-border py-1.5';

/** The champions' own height, empty, so nothing below moves when they arrive. */
const ChampionsSpace: React.FC = () => (
  <div aria-hidden="true" data-testid="champions-space">
    <div className="mt-3 mb-2 h-5" />
    <div className="lg:grid lg:grid-cols-3 lg:gap-x-6">
      {[0, 1, 2].map((row) => (
        <div key={row} className={CHAMPION_ROW}>
          <div className="size-12 bg-muted" />
        </div>
      ))}
    </div>
    <div className="mt-1 min-h-11" />
  </div>
);

/** Last season's champions and the way to its final standings. */
const LastChampions: React.FC = () => {
  const { seasonId, seasonName, champions, isLoading } = useLastChampions();
  if (isLoading) return <ChampionsSpace />;
  // No champion, or a read that failed: History can still tell.
  if (!seasonId || champions.length === 0) {
    return <BlockLink to="/history">Last season&apos;s champions</BlockLink>;
  }
  return (
    <>
      <h3 className="mt-3 mb-2 text-sm font-semibold">{seasonName} champions</h3>
      <ul className="lg:grid lg:grid-cols-3 lg:gap-x-6">
        {champions.map((champion) => (
          <li key={champion.teamId} className={CHAMPION_ROW}>
            <LogoSquare team={champion} className="w-12" />
            <div className="min-w-0">
              <p className="paper-mono text-xs">{champion.division}</p>
              <p className="paper-display text-[20px] leading-none [overflow-wrap:anywhere]">
                <TeamPageLink team={champion} />
              </p>
            </div>
          </li>
        ))}
      </ul>
      <BlockLink to={historySeasonHref(seasonId)}>{seasonName} final standings</BlockLink>
    </>
  );
};

/** Current Standings before the first game of the season, in every division. */
export const OffSeasonStandings: React.FC<{ rankings: Ranking[] }> = ({ rankings }) => {
  const { phase, nextStart, isLoading } = useSeasonPhase();

  if (phase === 'playoffs') {
    return <SeasonNotice as="h2" phase={phase} nextStart={null} nothingAhead />;
  }
  if (phase === 'between' || isLoading) {
    const isBetween = phase === 'between';
    return (
      <section className="paper-rule mb-4 border-border pt-3 text-foreground">
        {/* While the season loads the lines stay empty, at their own height. */}
        <h2 className="paper-display min-h-7 text-[28px] leading-none">
          {isBetween ? 'Between seasons' : <span className="sr-only">Current Standings</span>}
        </h2>
        {nextStart && (
          <p className="mt-2 min-h-5 text-sm">
            {isBetween && `The next season starts ${formatSpokenDay(nextStart)}.`}
          </p>
        )}
        {isBetween ? <LastChampions /> : <ChampionsSpace />}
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
