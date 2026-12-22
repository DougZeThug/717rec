import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { toast } from '@/hooks/useToast';
import {
  fetchAvailableTeams,
  fetchTeamMembership,
  joinTeamMembership,
  leaveTeamMembership,
} from '@/services/teams/TeamFetchService';
import { Team } from '@/types';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { errorLog } from '@/utils/logger';

interface TeamMembershipOptions {
  /**
   * Also read every team a player can ask to join. Off by default: the navbar
   * and most pages only need the membership, and this reads the whole teams
   * table. Only the join form turns it on.
   */
  withAvailableTeams?: boolean;
}

export function useTeamMembership({ withAvailableTeams = false }: TeamMembershipOptions = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);

  const {
    data: membership = null,
    isLoading: isFetching,
    error: membershipError,
    isLoadingError: membershipLoadFailed,
  } = useQuery({
    queryKey: ['team-membership', user?.id],
    queryFn: () => (user ? fetchTeamMembership(user.id) : Promise.resolve(null)),
    enabled: Boolean(user),
  });

  const {
    data: availableTeams = [] as Team[],
    error: availableTeamsError,
    isPending: availableTeamsPending,
    refetch: refetchAvailableTeams,
  } = useQuery({
    queryKey: ['available-teams'],
    queryFn: fetchAvailableTeams,
    enabled: withAvailableTeams && Boolean(user),
  });

  const error = membershipError ? 'Failed to load team membership' : null;

  // Resolves true when the request was sent and false when it was not, so the
  // join screen can keep the picked team after a failure and clear it after a
  // success. Failures are still shown as a toast, not thrown.
  const joinTeam = async (teamId: string): Promise<boolean> => {
    if (!user) {
      toast({
        title: 'Authentication required',
        description: 'You must be logged in to join a team',
        variant: 'destructive',
      });
      return false;
    }

    try {
      setIsLoading(true);

      await joinTeamMembership(user.id, teamId, Boolean(membership));

      // A refused row is still a row, so `membership` is truthy after a
      // rejection. Asking again is a fresh request, not a team change.
      // That is the only case: a member with a live membership sees the team
      // card, not the join form, so there is no team-switch path here.
      if (membership?.rejected_at) {
        toast({
          title: 'Request sent',
          description: 'Your new request to join the team has been submitted for admin approval',
        });
      } else {
        toast({
          title: 'Request sent',
          description: 'Your request to join the team has been submitted for admin approval',
        });
      }

      // Invalidate to refetch membership data
      await queryClient.invalidateQueries({ queryKey: ['team-membership', user.id] });
      return true;
    } catch (error) {
      errorLog('Error joining team:', error);
      // The screen may be stale (the row changed elsewhere): reload it.
      queryClient.invalidateQueries({ queryKey: ['team-membership', user.id] });
      toast({
        title: 'Failed to submit request',
        description: getUIErrorMessage(error),
        variant: 'destructive',
      });
      return false;
    } finally {
      setIsLoading(false);
    }
  };

  const leaveTeam = async () => {
    if (!user || !membership) return;

    try {
      setIsLoading(true);
      await leaveTeamMembership(user.id);

      // Invalidate to clear membership data
      await queryClient.invalidateQueries({ queryKey: ['team-membership', user.id] });
      toast({
        title: 'You left the team',
        description: "You've successfully left the team",
      });
    } catch (error) {
      errorLog('Error leaving team:', error);
      toast({
        title: 'Failed to leave team',
        description: getUIErrorMessage(error),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const refreshMembership = () => {
    if (user) {
      queryClient.invalidateQueries({ queryKey: ['team-membership', user.id] });
    }
  };

  /**
   * The membership as a place the person actually belongs, which a refused
   * request is not. `membership` is the raw row — the join screen needs it to
   * say the request was declined — but anywhere that answers "what is this
   * person's team", a refusal has to read as no team at all.
   */
  const activeMembership = membership?.rejected_at ? null : membership;

  return {
    membership,
    activeMembership,
    availableTeams,
    // The team list's own failure, so the join form can say it did not load
    // instead of "No teams available".
    availableTeamsError,
    // True while there is no list and no error: the first load, and Try again
    // after a failure (it clears the error before the list arrives, and waits
    // while offline). The join form shows a spinner then, not "No teams".
    // Also true for good when the list is not asked for (withAvailableTeams
    // off), so only a caller that turns it on may read it.
    availableTeamsPending,
    refetchAvailableTeams,
    isLoading,
    isFetching,
    error,
    // The read failed with no membership to show. `error` is also set after a
    // failed refresh that keeps the membership; Home's matches card reads this
    // one, so a dropped refresh there changes nothing.
    membershipLoadFailed,
    joinTeam,
    leaveTeam,
    refreshMembership,
  };
}
