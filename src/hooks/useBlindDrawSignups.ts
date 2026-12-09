import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/hooks/useToast';
import { BlindDrawService } from '@/services/BlindDrawService';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { errorLog } from '@/utils/logger';

// Fetch signup count for public display (no auth required)
export const useBlindDrawSignupCount = (eventDate?: string) => {
  return useQuery({
    queryKey: ['blind-draw-signup-count', eventDate],
    queryFn: () => {
      if (!eventDate) return 0;
      return BlindDrawService.fetchBlindDrawSignupCount(eventDate);
    },
    enabled: Boolean(eventDate),
    staleTime: 1000 * 60 * 2,
  });
};

// Fetch signups for admin view (requires admin role)
export const useBlindDrawSignups = (eventDate?: string) => {
  return useQuery({
    queryKey: ['blind-draw-signups', eventDate],
    queryFn: () => BlindDrawService.fetchBlindDrawSignups(eventDate),
    staleTime: 1000 * 60 * 2, // Cache for 2 minutes
  });
};

// Add a signup (public, no auth required)
export const useAddBlindDrawSignup = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    // Resolves with the sign-up's ticket number: its place in the sign-up
    // order for that night (the count of sign-ups, this one included). Null
    // when the count cannot be read; the sign-up itself still worked.
    mutationFn: async (
      input: Parameters<typeof BlindDrawService.createSignup>[0]
    ): Promise<number | null> => {
      await BlindDrawService.createSignup(input);
      try {
        const count = await BlindDrawService.fetchBlindDrawSignupCount(input.eventDate);
        return typeof count === 'number' && count > 0 ? count : null;
      } catch {
        return null;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blind-draw-signups'] });
      queryClient.invalidateQueries({ queryKey: ['blind-draw-signup-count'] });
    },
    onError: (error) => {
      errorLog('Signup error:', error);
      toast({
        title: 'Error',
        description: getUIErrorMessage(error, 'Failed to sign up'),
        variant: 'destructive',
      });
    },
  });
};

// Delete a signup (admin only)
export const useDeleteBlindDrawSignup = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: BlindDrawService.deleteSignup,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blind-draw-signups'] });
      toast({
        title: 'Signup removed',
        variant: 'success',
        description: 'Signup removed',
      });
    },
    onError: (error) => {
      errorLog('Delete error:', error);
      toast({
        title: 'Error',
        description: getUIErrorMessage(error, 'Failed to remove signup'),
        variant: 'destructive',
      });
    },
  });
};

// Clear signups (admin only). Takes the night to clear, or nothing to clear
// every night — see BlindDrawService.clearSignups.
export const useClearBlindDrawSignups = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: BlindDrawService.clearSignups,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['blind-draw-signups'] });
      toast({
        title: 'Signups cleared',
        variant: 'success',
        description: 'All signups cleared',
      });
    },
    onError: (error) => {
      errorLog('Clear error:', error);
      toast({
        title: 'Error',
        description: getUIErrorMessage(error, 'Failed to clear signups'),
        variant: 'destructive',
      });
    },
  });
};
