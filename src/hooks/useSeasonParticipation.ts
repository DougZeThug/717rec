import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/hooks/useToast';
import {
  ParticipationStatus,
  SeasonParticipationService,
} from '@/services/seasons/SeasonParticipationService';
import { SeasonQueryService } from '@/services/seasons/SeasonQueryService';
import { getUIErrorMessage } from '@/utils/errorHandler';

export type { ParticipationStatus };

// Get the confirmation season (active season with confirmation_open = true)
export const useConfirmationSeason = () => {
  return useQuery({
    queryKey: ['seasons', 'confirmation'],
    queryFn: SeasonQueryService.fetchConfirmationSeason,
  });
};

// Get participation status for a specific team
export const useTeamParticipation = (seasonId: string | undefined, teamId: string | undefined) => {
  return useQuery({
    queryKey: ['season-participation', seasonId, teamId],
    queryFn: () => {
      if (!seasonId || !teamId) return null;
      return SeasonParticipationService.fetchTeamParticipation(seasonId, teamId);
    },
    enabled: Boolean(seasonId) && Boolean(teamId),
  });
};

// Get all participations for a season (admin use)
export const useSeasonParticipations = (seasonId: string | undefined) => {
  return useQuery({
    queryKey: ['season-participations', seasonId],
    queryFn: () => {
      if (!seasonId) return [];
      return SeasonParticipationService.fetchSeasonParticipations(seasonId);
    },
    enabled: Boolean(seasonId),
  });
};

// Submit/update participation
export const useSubmitParticipation = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: SeasonParticipationService.submitParticipation,
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['season-participation', variables.seasonId, variables.teamId],
      });
      queryClient.invalidateQueries({ queryKey: ['season-participations', variables.seasonId] });
      toast({
        title: 'Saved',
        description: 'Your participation status has been recorded.',
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Couldn't save",
        description: getUIErrorMessage(error),
        variant: 'destructive',
      });
    },
  });
};
