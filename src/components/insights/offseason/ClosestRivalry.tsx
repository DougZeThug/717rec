import React, { useMemo } from 'react';

import { useRecordBookSource } from '@/hooks/history/useRecordBookSource';
import type { Team } from '@/types';
import { buildOffseasonStories } from '@/utils/history/offseasonStories';
import { leagueTodayKey } from '@/utils/leagueNight';

import { RivalryTicket } from './RivalryTicket';

/**
 * The ticket leaves the page when it is pressed, and its focus with it. The page
 * stays the same, so RouteFocusManager does not act: do here what it does.
 */
const focusPage = () => document.getElementById('main-content')?.focus({ preventScroll: true });

/**
 * For Compare with no team chosen: the first of the rivalries Insights prints,
 * between two teams that page offers. A team that is Hidden now is not in `teams`.
 * Without such a pair, `children` take its place.
 */
export const ClosestRivalry: React.FC<{
  teams: Team[];
  children: React.ReactNode;
}> = ({ teams, children }) => {
  // Off: it keeps the results that are here, and never reads them.
  const { data } = useRecordBookSource(false);
  const rivalry = useMemo(() => {
    const listed = new Set(teams.map(({ id }) => id));
    const stories = data && buildOffseasonStories(data, leagueTodayKey());
    return stories?.rivalries?.pairs.find(
      ({ first, second }) => listed.has(first.teamId) && listed.has(second.teamId)
    );
  }, [data, teams]);
  if (!rivalry) return children;

  return (
    <section>
      <h2 className="paper-mono mb-2 text-xs font-semibold">Closest rivalry</h2>
      <RivalryTicket rivalry={rivalry} big onClick={focusPage} />
      <p className="pt-3 text-xs text-muted-foreground">All-time, playoffs included.</p>
    </section>
  );
};
