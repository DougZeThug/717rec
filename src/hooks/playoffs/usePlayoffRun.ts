import { useQuery } from '@tanstack/react-query';

import { useBracketData } from '@/hooks/brackets/useBracketData';
import { useFinalStandings } from '@/hooks/brackets/useFinalStandings';
import { fetchTeamBracket } from '@/services/brackets/BracketReadService';
import { liveRefetchInterval } from '@/utils/leagueNight';
import { type PlayoffRun, readPlayoffRun } from '@/utils/playoffs/playoffRun';

/** What the bracket says about one team in the season whose playoffs are on. */
export type PlayoffRunState =
  | PlayoffRun
  /** The season has no bracket yet. */
  | { kind: 'notPosted' }
  /** The season has brackets, and the team is in none of them. */
  | { kind: 'notIn' };

export const usePlayoffRun = (teamId: string, seasonId: string) => {
  const entry = useQuery({
    queryKey: ['brackets', 'team-entry', seasonId, teamId],
    queryFn: () => fetchTeamBracket(teamId, seasonId),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    // Wrapped: TanStack passes the query as the first argument.
    refetchInterval: () => liveRefetchInterval(),
  });
  const bracketId = entry.data?.bracketId ?? null;
  const bracket = useBracketData(bracketId, { follow: true });

  const drawn = bracketId ? bracket.data : null;
  const run: PlayoffRun = drawn ? readPlayoffRun(drawn, teamId) : { kind: 'unknown' };
  // Places are stored after the bracket ends. Until then the ticket names none.
  const hasPlace = drawn?.state === 'completed';
  const standings = useFinalStandings(bracketId ?? '', hasPlace && Boolean(bracketId));
  const place = standings.data?.find((row) => row.teams?.id === teamId)?.placement ?? null;

  const readState = (): PlayoffRunState | null => {
    if (!entry.data) return null;
    if (!entry.data.hasBrackets) return { kind: 'notPosted' };
    if (!bracketId) return { kind: 'notIn' };
    return bracket.data === undefined ? null : run;
  };

  return {
    /** Null while it loads, and after a failed first read. */
    state: readState(),
    bracketId,
    bracketTitle: drawn?.title ?? null,
    place,
    isError: entry.isLoadingError || (bracketId !== null && bracket.isLoadingError),
    retry: () => {
      const failed = entry.isLoadingError ? entry.refetch() : bracket.refetch();
      failed.catch(() => undefined);
    },
  };
};
