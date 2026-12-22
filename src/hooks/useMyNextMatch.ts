import { useMemo } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { useOverdueClock } from '@/hooks/useOverdueClock';
import { useTeamMatches } from '@/hooks/useTeamMatches';
import { useTeamMembership } from '@/hooks/useTeamMembership';
import { Match } from '@/types';
import { leagueNightKey } from '@/utils/leagueNight';
import { nextMyMatchCardBoundary, pickMyMatchCard } from '@/utils/myMatchNight';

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
  /** `matches` is a finished night held for its results window (holdFinishedNight). */
  isFinishedNight: boolean;
  /** The next night to play while a finished night is held; empty otherwise. */
  nextMatches: MatchWithOpponent[];
  /** Unscored matches 16+ hours old that are not in `matches`, oldest first. */
  overdueMatches: MatchWithOpponent[];
  /** An approved member, matches loaded, and no active season: the off-season. */
  isOffSeason: boolean;
  /**
   * The membership or the matches failed to load, with nothing to show. A
   * failed refresh keeps what loaded before, so it is not an error here.
   */
  isError: boolean;
  /** Loads again whichever of the two failed. */
  refetch: () => void;
}

/**
 * Helper to get the date string (YYYY-MM-DD) from a match date.
 * Match times are stored as UTC timestamps, and a late-evening game falls after
 * UTC midnight. The key is the league night (America/New_York), so every
 * viewer, in any time zone, gets the night the match is played on.
 */
export const getMatchDateKey = (match: Match): string | null => leagueNightKey(match.date);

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
    membershipLoadFailed,
    refreshMembership,
  } = useTeamMembership();

  // Use lightweight team-specific hook instead of loading all matches
  const myTeamId = membership?.team_id;
  const {
    upcomingMatches,
    pastMatches: completedMatches,
    isLoadingMatches: matchesLoading,
    isMatchesError,
    isOffSeason: noActiveSeason,
    refetchMatches,
  } = useTeamMatches(myTeamId);

  const allMatches = useMemo(
    () => [...upcomingMatches, ...completedMatches],
    [upcomingMatches, completedMatches]
  );
  // Moves on when a match crosses the overdue line or a finished night's results
  // window ends, so a card left open updates.
  const now = useOverdueClock(allMatches, nextMyMatchCardBoundary);

  const result = useMemo(() => {
    // No user or still loading
    if (!user || membershipLoading || matchesLoading) {
      return {
        matches: [],
        myTeam: null,
        hasTeamMembership: false,
        isPreviousMatches: false,
        isFinishedNight: false,
        nextMatches: [],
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
        isFinishedNight: false,
        nextMatches: [],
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
    // no longer becomes "next": it goes to overdueMatches instead. A night that
    // is all final stays until its last start + 16 h, with the next night apart.
    const { night, isPrevious, overdue, isFinished, next } = pickMyMatchCard(allMatches, now);

    return {
      matches: night.map(buildMatchInfo),
      myTeam,
      hasTeamMembership: true,
      isPreviousMatches: isPrevious,
      isFinishedNight: isFinished,
      nextMatches: next.map(buildMatchInfo),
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
    isOffSeason: Boolean(
      result.hasTeamMembership && noActiveSeason && !isMatchesError && !membershipLoadFailed
    ),
    // Matches only count for an approved member: nobody else gets the card.
    isError: Boolean(user && (membershipLoadFailed || (isMatchesError && membership?.is_approved))),
    refetch,
  };
};
