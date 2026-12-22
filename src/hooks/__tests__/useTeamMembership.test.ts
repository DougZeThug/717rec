import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useTeamMembership } from '../useTeamMembership';

vi.mock('@/contexts/auth-context', () => ({ useAuth: vi.fn() }));
vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamMembership: vi.fn(),
  fetchAvailableTeams: vi.fn(),
  joinTeamMembership: vi.fn(),
  leaveTeamMembership: vi.fn(),
}));
vi.mock('@/hooks/useToast', () => ({ toast: vi.fn() }));
vi.mock('@/utils/logger', () => ({ errorLog: vi.fn() }));

import { useAuth } from '@/contexts/auth-context';
import { toast } from '@/hooks/useToast';
import {
  fetchAvailableTeams,
  fetchTeamMembership,
  joinTeamMembership,
  leaveTeamMembership,
} from '@/services/teams/TeamFetchService';
import type { Team } from '@/types';

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
};

const mockMembership = { id: 'm1', team_id: 'team-1' };
const mockTeams = [{ id: 'team-2' }] as unknown as Team[];

describe('useTeamMembership', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is disabled when there is no user', () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: null });

    const { result } = renderHook(() => useTeamMembership(), {
      wrapper: createWrapper(),
    });

    expect(fetchTeamMembership).not.toHaveBeenCalled();
    expect(result.current.membership).toBeNull();
    expect(result.current.isFetching).toBe(false);
  });

  it('shows fetching state while loading membership', () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockReturnValue(new Promise(vi.fn()));
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const { result } = renderHook(() => useTeamMembership(), {
      wrapper: createWrapper(),
    });

    expect(result.current.isFetching).toBe(true);
  });

  // The navbar mounts this hook on every page for a signed-in player. It used
  // to read the whole teams table each time, for a list only the join form shows.
  it('does not read the team list unless asked', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(mockMembership);
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockResolvedValue(mockTeams);

    const { result } = renderHook(() => useTeamMembership(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isFetching).toBe(false));

    expect(result.current.membership).toEqual(mockMembership);
    expect(fetchAvailableTeams).not.toHaveBeenCalled();
    expect(result.current.availableTeams).toEqual([]);
  });

  it('returns membership and available teams on success', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(mockMembership);
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockResolvedValue(mockTeams);

    const { result } = renderHook(() => useTeamMembership({ withAvailableTeams: true }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isFetching).toBe(false));

    expect(result.current.membership).toEqual(mockMembership);
    expect(result.current.availableTeams).toEqual(mockTeams);
    expect(result.current.error).toBeNull();
    expect(fetchTeamMembership).toHaveBeenCalledWith('user-1');
  });

  it('reports an error string when the membership query fails', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('boom'));
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockResolvedValue([]);

    const { result } = renderHook(() => useTeamMembership(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.error).toBe('Failed to load team membership'));
    // Nothing loaded before, so this is a failure with nothing to show.
    expect(result.current.membershipLoadFailed).toBe(true);
  });

  // `error` stays set for its other readers. Home's matches card reads
  // membershipLoadFailed, so a dropped refresh does not say "couldn't load".
  it('keeps the membership after a failed refresh, and does not call it a failed load', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(mockMembership);

    const { result } = renderHook(() => useTeamMembership(), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.membership).toEqual(mockMembership));
    expect(result.current.membershipLoadFailed).toBe(false);

    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockRejectedValue(
      new Error('Failed to fetch')
    );
    act(() => {
      result.current.refreshMembership();
    });

    await waitFor(() => expect(result.current.error).toBe('Failed to load team membership'));
    expect(result.current.membership).toEqual(mockMembership);
    expect(result.current.membershipLoadFailed).toBe(false);
  });

  it('reports a failed team list and loads it again on retry', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('boom'));

    const { result } = renderHook(() => useTeamMembership({ withAvailableTeams: true }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.availableTeamsError).toBeInstanceOf(Error));
    expect(result.current.availableTeams).toEqual([]);
    expect(result.current.availableTeamsPending).toBe(false);
    // The membership loaded fine, so its own error stays clear.
    expect(result.current.error).toBeNull();

    // The retry clears the error before the list arrives: it reads as pending
    // again, so the join form does not say "No teams available" meanwhile.
    let resolveTeams: ((teams: typeof mockTeams) => void) | undefined;
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockReturnValue(
      new Promise((resolve) => {
        resolveTeams = resolve;
      })
    );
    let retry: Promise<unknown> = Promise.resolve();
    act(() => {
      retry = result.current.refetchAvailableTeams();
    });
    await waitFor(() => expect(result.current.availableTeamsPending).toBe(true));
    expect(result.current.availableTeamsError).toBeNull();
    expect(result.current.availableTeams).toEqual([]);

    await act(async () => {
      resolveTeams?.(mockTeams);
      await retry;
    });

    await waitFor(() => expect(result.current.availableTeamsError).toBeNull());
    expect(result.current.availableTeams).toEqual(mockTeams);
    expect(result.current.availableTeamsPending).toBe(false);
  });

  // B-18: a refused request keeps its row, so `membership` is truthy for
  // somebody with no team. The hook has to tell that apart from an approved or
  // pending membership, both for the wording it shows and for activeMembership,
  // which is what every "what is this person's team" caller reads.
  describe('a refused request', () => {
    const refused = { id: 'm1', team_id: 'team-1', rejected_at: '2026-08-05T12:00:00.000Z' };

    const renderWithMembership = async (membership: unknown) => {
      (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
      (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(membership);
      (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockResolvedValue(mockTeams);
      const { result } = renderHook(() => useTeamMembership(), { wrapper: createWrapper() });
      await waitFor(() => expect(result.current.isFetching).toBe(false));
      return result;
    };

    it('drops it from activeMembership while keeping the raw row', async () => {
      const result = await renderWithMembership(refused);

      expect(result.current.membership).toEqual(refused);
      expect(result.current.activeMembership).toBeNull();
    });

    it('keeps a pending membership in activeMembership', async () => {
      const result = await renderWithMembership(mockMembership);

      expect(result.current.activeMembership).toEqual(mockMembership);
    });

    it('calls asking again a new request, not a team change', async () => {
      const result = await renderWithMembership(refused);

      await act(async () => {
        await result.current.joinTeam('team-2');
      });

      expect(joinTeamMembership).toHaveBeenCalledWith('user-1', 'team-2', true);
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: 'Your new request to join the team has been submitted for admin approval',
        })
      );
    });

    it('tells the service a live membership is a change, and reports a join', async () => {
      const result = await renderWithMembership(mockMembership);

      await act(async () => {
        await result.current.joinTeam('team-2');
      });

      // The service still learns this is a change, so the row is reused.
      expect(joinTeamMembership).toHaveBeenCalledWith('user-1', 'team-2', true);

      // There is no team-switch control in the product: a member sees the team
      // card with Leave Team, never a team picker. So the message is the plain
      // join one, and the separate "change teams" wording has been removed.
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: 'Your request to join the team has been submitted for admin approval',
        })
      );
    });
  });

  // A join that matched no row means the screen was stale. The service says so;
  // the hook must also reload the membership so the screen heals by itself.
  it('reloads the membership after a join that fails', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(mockMembership);
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockResolvedValue(mockTeams);
    (joinTeamMembership as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('no row'));

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const wrapper = ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = renderHook(() => useTeamMembership(), { wrapper });
    await waitFor(() => expect(result.current.isFetching).toBe(false));

    let sent: boolean | undefined;
    await act(async () => {
      sent = await result.current.joinTeam('team-2');
    });

    // false tells the join screen to keep the picked team for a retry.
    expect(sent).toBe(false);
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Failed to submit request', variant: 'destructive' })
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['team-membership', 'user-1'] });
  });

  it('says a join was sent by resolving true', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
    (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(null);
    (fetchAvailableTeams as ReturnType<typeof vi.fn>).mockResolvedValue(mockTeams);

    const { result } = renderHook(() => useTeamMembership(), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isFetching).toBe(false));

    let sent: boolean | undefined;
    await act(async () => {
      sent = await result.current.joinTeam('team-2');
    });

    expect(sent).toBe(true);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Request sent' }));
  });

  it('guards joinTeam when there is no user', async () => {
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: null });

    const { result } = renderHook(() => useTeamMembership(), {
      wrapper: createWrapper(),
    });

    let sent: boolean | undefined;
    await act(async () => {
      sent = await result.current.joinTeam('team-9');
    });

    expect(sent).toBe(false);
    expect(toast).toHaveBeenCalled();
    expect(joinTeamMembership).not.toHaveBeenCalled();
  });

  describe('leaving a team', () => {
    const renderWithSpy = () => {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      const wrapper = ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client: queryClient }, children);
      const view = renderHook(() => useTeamMembership(), { wrapper });
      return { ...view, invalidateSpy };
    };

    beforeEach(() => {
      (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
      (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(mockMembership);
    });

    it('leaves, reloads the membership and says so', async () => {
      (leaveTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      const { result, invalidateSpy } = renderWithSpy();
      await waitFor(() => expect(result.current.membership).toEqual(mockMembership));

      await act(async () => {
        await result.current.leaveTeam();
      });

      expect(leaveTeamMembership).toHaveBeenCalledWith('user-1');
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['team-membership', 'user-1'] });
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'You left the team' }));
      expect(result.current.isLoading).toBe(false);
    });

    it('shows a failure and stops loading when leaving fails', async () => {
      (leaveTeamMembership as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('denied'));
      const { result } = renderWithSpy();
      await waitFor(() => expect(result.current.membership).toEqual(mockMembership));

      await act(async () => {
        await result.current.leaveTeam();
      });

      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Failed to leave team', variant: 'destructive' })
      );
      expect(result.current.isLoading).toBe(false);
    });

    it('does nothing when there is no membership to leave', async () => {
      (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(null);
      const { result } = renderWithSpy();
      await waitFor(() => expect(result.current.isFetching).toBe(false));

      await act(async () => {
        await result.current.leaveTeam();
      });

      expect(leaveTeamMembership).not.toHaveBeenCalled();
      expect(toast).not.toHaveBeenCalled();
    });
  });

  describe('refreshMembership', () => {
    it('reloads the membership for a signed-in player', () => {
      (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: { id: 'user-1' } });
      (fetchTeamMembership as ReturnType<typeof vi.fn>).mockResolvedValue(mockMembership);
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      const wrapper = ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client: queryClient }, children);
      const { result } = renderHook(() => useTeamMembership(), { wrapper });

      act(() => result.current.refreshMembership());

      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['team-membership', 'user-1'] });
    });

    it('does nothing when no one is signed in', () => {
      (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({ user: null });
      const queryClient = new QueryClient();
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      const wrapper = ({ children }: { children: React.ReactNode }) =>
        React.createElement(QueryClientProvider, { client: queryClient }, children);
      const { result } = renderHook(() => useTeamMembership(), { wrapper });

      act(() => result.current.refreshMembership());

      expect(invalidateSpy).not.toHaveBeenCalled();
    });
  });
});
