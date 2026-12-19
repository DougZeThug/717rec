import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '@/hooks/useToast';
import {
  ScoreholioLiveService,
  type ScoreholioLiveSettingsInput,
} from '@/services/ScoreholioLiveService';
import { getUIErrorMessage } from '@/utils/errorHandler';

const ROOT = ['scoreholio-live'];

/** `scope` keeps public and admin results apart: RLS returns different rows to each. */
export const useScoreholioLiveSettings = (scope: 'public' | 'admin' = 'public', enabled = true) =>
  useQuery({
    queryKey: [...ROOT, 'settings', scope],
    queryFn: ScoreholioLiveService.fetchSettings,
    // Off when the caller does not need it (Home's event card asks only when
    // its button points at the live page).
    enabled,
    staleTime: 1000 * 60,
    // A new weekly link reaches open pages without a reload.
    refetchInterval: 1000 * 60 * 2,
  });

export const useScoreholioPublicOverlayKey = (enabled: boolean) =>
  useQuery({
    queryKey: [...ROOT, 'public-overlay-key'],
    queryFn: ScoreholioLiveService.fetchPublicOverlayKey,
    enabled,
  });

export const useScoreholioOverlayKey = (enabled: boolean) =>
  useQuery({
    queryKey: [...ROOT, 'overlay-key'],
    queryFn: ScoreholioLiveService.fetchOverlayKey,
    enabled,
  });

export const useScoreholioLiveMutations = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const onError = (action: string) => (error: Error) =>
    toast({
      title: `Couldn't ${action}`,
      description: getUIErrorMessage(error),
      variant: 'destructive',
    });

  const saveSettings = useMutation({
    mutationFn: (input: ScoreholioLiveSettingsInput) => ScoreholioLiveService.updateSettings(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOT });
      toast({ title: 'Saved', description: 'Live blind draw settings updated' });
    },
    onError: onError('save settings'),
  });

  const saveOverlayKey = useMutation({
    mutationFn: ({ id, key }: { id: string; key: string | null }) =>
      ScoreholioLiveService.updateOverlayKey(id, key),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOT });
      toast({ title: 'Saved', description: 'Overlay key saved' });
    },
    onError: onError('save overlay key'),
  });

  // One mutation for both writes: key first, so the page never turns on without
  // a usable key, and the cache refreshes only after both writes finish.
  const saveAll = useMutation({
    mutationFn: async ({
      settings,
      key,
    }: {
      settings: ScoreholioLiveSettingsInput;
      key: { id: string; key: string | null } | null;
    }) => {
      if (key) await ScoreholioLiveService.updateOverlayKey(key.id, key.key);
      await ScoreholioLiveService.updateSettings(settings);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ROOT });
      toast({ title: 'Saved', description: 'Live blind draw settings updated' });
    },
    onError: (error: Error) => {
      // A key write may have landed before the failure, so reload what is saved.
      queryClient.invalidateQueries({ queryKey: ROOT });
      onError('save settings')(error);
    },
  });

  return {
    saveAll: saveAll.mutateAsync,
    saveSettings: saveSettings.mutateAsync,
    saveOverlayKey: saveOverlayKey.mutateAsync,
    isSaving: saveAll.isPending || saveSettings.isPending || saveOverlayKey.isPending,
  };
};
