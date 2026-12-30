import { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router';

import type { Team } from '@/types';
import { dropMatchesParams } from '@/utils/compareLinks';

/**
 * The team an address names, or null. An id that matches no listed team is an
 * empty side rather than "leave this one alone": the address is what the page
 * shows, so taking a team out of the address has to take it off the page.
 */
const findTeam = (teams: Team[] | undefined, id: string | null): Team | null =>
  id ? (teams?.find((team) => team.id === id) ?? null) : null;

const withPair = (
  current: URLSearchParams,
  team1: Team | null,
  team2: Team | null
): URLSearchParams => {
  const params = new URLSearchParams(current);
  params.delete('team1');
  params.delete('team2');
  // The open match list belongs to the pair of the link, not to the next one.
  dropMatchesParams(params);
  if (team1) params.set('team1', team1.id);
  if (team2) params.set('team2', team2.id);
  return params;
};

interface CompareUrlState {
  team1: Team | null;
  team2: Team | null;
  setTeam1: (team: Team | null) => void;
  setTeam2: (team: Team | null) => void;
  swapTeams: () => void;
}

/**
 * The two compared teams, read straight from the address (`?team1=&team2=`).
 *
 * They used to live in state as well, with one effect to read the address and
 * another to write it. When the teams were already loaded (Back to the page),
 * the writer ran before the reader's picks had landed: it emptied the address,
 * and the two then undid each other until React stopped the page. With one
 * source there is nothing to keep in step.
 *
 * Every write replaces the history entry: the pair is a view, not a place.
 */
export const useCompareUrlState = (teams: Team[] | undefined): CompareUrlState => {
  const [searchParams, setSearchParams] = useSearchParams();
  const id1 = searchParams.get('team1');
  const id2 = searchParams.get('team2');

  const team1 = findTeam(teams, id1);
  // The dropdowns each leave out what the other has chosen, so only a
  // hand-written address can name one team twice. It keeps the left side.
  const team2 = id2 === id1 ? null : findTeam(teams, id2);

  const writePair = useCallback(
    (left: Team | null, right: Team | null) =>
      setSearchParams((current) => withPair(current, left, right), { replace: true }),
    [setSearchParams]
  );

  // Take an id the page cannot show out of the address, so a shared link says
  // what the page says. Never before the teams are here: until then every id
  // is unknown, and this would erase a good link (UX audit CP-01).
  const hasTeams = Boolean(teams?.length);
  const showsAddress = (team1?.id ?? null) === id1 && (team2?.id ?? null) === id2;
  useEffect(() => {
    if (hasTeams && !showsAddress) writePair(team1, team2);
  }, [hasTeams, showsAddress, team1, team2, writePair]);

  return {
    team1,
    team2,
    setTeam1: (team) => writePair(team, team2),
    setTeam2: (team) => writePair(team1, team),
    swapTeams: () => writePair(team2, team1),
  };
};
