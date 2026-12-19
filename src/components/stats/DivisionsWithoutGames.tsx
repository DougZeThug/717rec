import { format } from 'date-fns';
import React from 'react';
import { Link } from 'react-router';

import { useActiveSeason } from '@/hooks/useSeasons';
import { cn } from '@/lib/utils';
import type { Ranking } from '@/types';
import { sortHistoryDivisions } from '@/utils/historyDivisionUtils';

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
  /** The mono caps status line, e.g. "No games yet". */
  status: string;
  divisions: DivisionCount[];
  /** Off-season only: a plain link to last season's champions. */
  showHistoryLink?: boolean;
  /**
   * Keep the link's line empty while the season is still loading. The link
   * shows in the off-season, which is not known until the season arrives; a
   * line that appeared then pushed everything below it down the page.
   */
  reserveHistoryLink?: boolean;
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
  showHistoryLink = false,
  reserveHistoryLink = false,
  className,
}) => (
  <div
    data-testid="divisions-without-games"
    className={cn('paper-rule border-border py-2.5 text-foreground', className)}
  >
    <p className="paper-mono text-xs text-muted-foreground">{status}</p>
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
    {showHistoryLink && (
      <Link
        to="/history"
        className="paper-mono mt-1 inline-flex min-h-11 items-center text-xs underline underline-offset-4 hover:no-underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        Last season&apos;s champions →
      </Link>
    )}
    {!showHistoryLink && reserveHistoryLink && (
      <div aria-hidden="true" data-testid="history-link-space" className="mt-1 min-h-11" />
    )}
  </div>
);

/** The status line before any division has a game, from the active season. */
const useOffSeasonStatus = (): { status: string; isPending: boolean } => {
  const { data: season, isSuccess, isPending } = useActiveSeason();
  // While the season loads (or if it fails) say only what the standings show.
  if (!isSuccess) return { status: 'No games yet', isPending };
  if (!season) return { status: 'Off-season · No games yet', isPending: false };
  const today = format(new Date(), 'yyyy-MM-dd');
  if (season.start_date && season.start_date > today) {
    return { status: 'Season not started', isPending: false };
  }
  return { status: 'No games yet', isPending: false };
};

/** Current Standings before the first game of the season, in every division. */
export const OffSeasonStandings: React.FC<{ rankings: Ranking[] }> = ({ rankings }) => {
  const { status, isPending } = useOffSeasonStatus();
  return (
    <DivisionsWithoutGames
      status={status}
      divisions={countDivisions(rankings)}
      showHistoryLink={status.startsWith('Off-season')}
      reserveHistoryLink={isPending}
    />
  );
};
