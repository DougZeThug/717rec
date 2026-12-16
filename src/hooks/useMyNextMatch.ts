import { format, isValid, parseISO } from 'date-fns';
import { useMemo } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { useOverdueClock } from '@/hooks/useOverdueClock';
import { useTeamMatches } from '@/hooks/useTeamMatches';
import { useTeamMembership } from '@/hooks/useTeamMembership';
import { Match } from '@/types';
import { pickMyMatchNight } from '@/utils/myMatchNight';

interface TeamInfo {
  id: string;
  name: string;
  logoUrl: string | null;
}

interface MatchWithOpponent {
  match: Match;
  opponent: TeamInfo;
  weekNumber: number | null;
}

interface MyNextMatchResult {
  matches: MatchWithOpponent[];
  myTeam: TeamInfo | null;
  isLoading: boolean;
  hasTeamMembership: boolean;
  isPreviousMatches: boolean;
  /** Unscored matches 16+ hours old that are not in `matches`, oldest first. */
  overdueMatches: MatchWithOpponent[];
  /** The membership or the matches failed to load. */
  isError: boolean;
  /** Loads again whichever of the two failed. */
  refetch: () => void;
}

/**
 * Helper to get the date string (YYYY-MM-DD) from a match date.
 * Match times are stored as UTC timestamps, so the key must be built in local
 * time — otherwise a late-evening game that falls after UTC midnight gets a
 * different key from earlier games on the same local day and is dropped from
 * the group. Local time also matches the day the UI renders for the match.
 */
export const getMatchDateKey = (match: Match): string | null => {
  if (!match.date) return null;
  const matchDate = parseISO(match.date);
  if (!isValid(matchDate)) return null;
  return format(matchDate, 'yyyy-MM-dd');
};

/**
 * Hook to get the logged-in user's matches for the home card.
 * Returns every match of the active league night (see pickMyMatchNight), falls
 * back to the last night played, and lists overdue unscored matches apart.
 */
export const useMyNextMatch = (): MyNextMatchResult => {
  const { user } = useAuth();
  // isFetching is the membership *query*; useTeamMembership's isLoading is a
  // join/leave mutation flag and is false throughout the first fetch.
  const {
    membership,
    isFetching: membershipLoading,
    error: membershipError,
    refreshMembership,
  } = useTeamMembership();

  // Use lightweight team-specific hook instead of loading all matches
  const myTeamId = membership?.team_id;
  const {
    upcomingMatches,
    pastMatches: completedMatches,
    isLoadingMatches: matchesLoading,
    isMatchesError,
    refetchMatches,
  } = useTeamMatches(myTeamId);

  const allMatches = useMemo(
    () => [...upcomingMatches, ...completedMatches],
    [upcomingMatches, completedMatches]
  );
  // Moves on when a match crosses the overdue line, so a card left open updates.
  const now = useOverdueClock(allMatches);

  const result = useMemo(() => {
    // No user or still loading
    if (!user || membershipLoading || matchesLoading) {
      return {
        matches: [],
        myTeam: null,
        hasTeamMembership: false,
        isPreviousMatches: false,
        overdueMatches: [],
      };
    }

    // User is not on a team or not approved
    if (!membership?.team_id || !membership?.is_approved) {
      return {
        matches: [],
        myTeam: null,
        hasTeamMembership: false,
        isPreviousMatches: false,
        overdueMatches: [],
      };
    }

    const myTeamName = membership.team?.name || 'My Team';
    // Use logoUrl first, fall back to imageUrl
    const myTeamLogo = membership.team?.logoUrl || membership.team?.imageUrl || null;

    const myTeam: TeamInfo = {
      id: membership.team_id,
      name: myTeamName,
      logoUrl: myTeamLogo,
    };

    // Helper to build match info with opponent details
    const buildMatchInfo = (match: Match): MatchWithOpponent => {
      const isTeam1 = match.team1Id === myTeamId;
      const opponentDetails = isTeam1 ? match.team2Details : match.team1Details;
      const opponentId = isTeam1 ? match.team2Id : match.team1Id;

      const opponent: TeamInfo = {
        id: opponentId,
        name: opponentDetails?.name || 'TBD',
        logoUrl: opponentDetails?.image_url || opponentDetails?.logo_url || null,
      };

      return {
        match,
        opponent,
        weekNumber: match.round_number || null,
      };
    };

    // Tonight's league night (played and unplayed), else matches with no date
    // yet, else the last night played. An unscored match from an earlier week
    // no longer becomes "next": it goes to overdueMatches instead.
    const { night, isPrevious, overdue } = pickMyMatchNight(allMatches, now);

    return {
      matches: night.map(buildMatchInfo),
      myTeam,
      hasTeamMembership: true,
      isPreviousMatches: isPrevious,
      overdueMatches: overdue.map(buildMatchInfo),
    };
  }, [user, membership, membershipLoading, matchesLoading, allMatches, now, myTeamId]);

  const refetch = () => {
    if (membershipError) refreshMembership();
    // A failed refetch shows in the query's own error state, so the promise
    // needs no handling beyond this.
    if (isMatchesError) refetchMatches().catch(() => undefined);
  };

  return {
    ...result,
    isLoading: !user ? false : membershipLoading || matchesLoading,
    // Matches only count for an approved member: nobody else gets the card.
    isError: Boolean(user && (membershipError || (isMatchesError && membership?.is_approved))),
    refetch,
  };
};
