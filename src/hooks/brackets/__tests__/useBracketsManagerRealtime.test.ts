import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Hoist mutable state used inside vi.mock factories
const { mockToast, mockRemoveChannel, mockChannel, mockFrom, mockFromSingle } = vi.hoisted(() => {
  const mockToast = vi.fn();
  const mockRemoveChannel = vi.fn();
  const mockFromSingle = vi.fn().mockResolvedValue({ data: { id: 42 }, error: null });
  // Build the from() chain inline — intermediate fns not needed outside this scope
  const mockFrom = vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        limit: vi.fn(() => ({
          single: mockFromSingle,
        })),
      })),
    })),
  }));
  const mockChannel = { on: vi.fn(), subscribe: vi.fn() };
  return { mockToast, mockRemoveChannel, mockChannel, mockFrom, mockFromSingle };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: vi.fn(() => mockChannel),
    removeChannel: mockRemoveChannel,
    from: mockFrom,
  },
}));

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock('@/utils/logger', () => ({
  bracketLog: vi.fn(),
  errorLog: vi.fn(),
  log: vi.fn(),
}));

import { supabase } from '@/integrations/supabase/client';

import { __resetBracketRealtimeCoalescerForTests } from '../bracketRealtimeCoalescer';
import { useBracketsManagerRealtime } from '../useBracketsManagerRealtime';

const BRACKET_ID = 'bracket-abc';
const STAGE_ID = 42;

// Track callbacks fired by the channel stub
let capturedPayloadCallback: ((payload: unknown) => void) | null = null;
let capturedSubscribeCallback: ((status: string) => void) | null = null;

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return {
    queryClient,
    wrapper: ({ children }: { children: React.ReactNode }) =>
      React.createElement(QueryClientProvider, { client: queryClient }, children),
  };
};

describe('useBracketsManagerRealtime', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    __resetBracketRealtimeCoalescerForTests();
    capturedPayloadCallback = null;
    capturedSubscribeCallback = null;

    mockChannel.on.mockImplementation(
      (_event: string, _filter: unknown, cb: (payload: unknown) => void) => {
        capturedPayloadCallback = cb;
        return mockChannel;
      }
    );
    mockChannel.subscribe.mockImplementation((cb: (status: string) => void) => {
      capturedSubscribeCallback = cb;
      return mockChannel;
    });
    (supabase.channel as ReturnType<typeof vi.fn>).mockReturnValue(mockChannel);
    mockFromSingle.mockResolvedValue({ data: { id: STAGE_ID }, error: null });
  });

  it('does not create a channel when bracketId is null', () => {
    const { wrapper } = createWrapper();
    renderHook(() => useBracketsManagerRealtime(null), { wrapper });
    expect(supabase.channel).not.toHaveBeenCalled();
  });

  it('uses providedStageId directly without fetching from DB', async () => {
    const { wrapper } = createWrapper();
    renderHook(() => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID), { wrapper });
    await waitFor(() => expect(supabase.channel).toHaveBeenCalled());
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('fetches stageId from stage table when not provided', async () => {
    const { wrapper } = createWrapper();
    renderHook(() => useBracketsManagerRealtime(BRACKET_ID), { wrapper });
    await waitFor(() => expect(mockFrom).toHaveBeenCalledWith('stage'));
  });

  it('calls .on() with the correct postgres_changes filter', async () => {
    const { wrapper } = createWrapper();
    renderHook(() => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID), { wrapper });
    await waitFor(() => expect(mockChannel.on).toHaveBeenCalled());
    expect(mockChannel.on).toHaveBeenCalledWith(
      'postgres_changes',
      expect.objectContaining({
        event: '*',
        schema: 'public',
        table: 'match',
        filter: `stage_id=eq.${STAGE_ID}`,
      }),
      expect.any(Function)
    );
  });

  it('sets realtimeEnabled=true when subscription status is SUBSCRIBED', async () => {
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID), {
      wrapper,
    });
    await waitFor(() => expect(capturedSubscribeCallback).not.toBeNull());
    const subscribeCb = capturedSubscribeCallback as (status: string) => void;
    act(() => {
      subscribeCb('SUBSCRIBED');
    });
    await waitFor(() => expect(result.current.realtimeEnabled).toBe(true));
  });

  it('sets realtimeEnabled=false on CHANNEL_ERROR', async () => {
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID), {
      wrapper,
    });
    await waitFor(() => expect(capturedSubscribeCallback).not.toBeNull());
    const subscribeCb = capturedSubscribeCallback as (status: string) => void;
    act(() => {
      subscribeCb('SUBSCRIBED');
    });
    await waitFor(() => expect(result.current.realtimeEnabled).toBe(true));
    act(() => {
      subscribeCb('CHANNEL_ERROR');
    });
    await waitFor(() => expect(result.current.realtimeEnabled).toBe(false));
  });

  it('coalesces a burst of payload events into ONE invalidation and ONE toast', async () => {
    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    renderHook(() => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID), { wrapper });
    await waitFor(() => expect(capturedPayloadCallback).not.toBeNull());
    const payloadCb = capturedPayloadCallback as (payload: unknown) => void;

    vi.useFakeTimers();
    try {
      // One admin save emits several row events in quick succession.
      act(() => {
        for (let i = 0; i < 5; i++) payloadCb({ eventType: 'UPDATE', new: { id: i } });
      });
      // Nothing happens until the debounce window closes.
      expect(invalidateSpy).not.toHaveBeenCalled();
      expect(mockToast).not.toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(1600);
      });

      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['bracket-data', BRACKET_ID] })
      );
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({ queryKey: ['bracket-info', BRACKET_ID] })
      );
      expect(mockToast).toHaveBeenCalledTimes(1);
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bracket updated' }));
    } finally {
      vi.useRealTimers();
    }
  });

  // Scores can change after the page read the bracket and before the channel is
  // open. Those changes send no event, so every connection reads again.
  it('refreshes this bracket, with no toast, on the first connection and on a reconnect', async () => {
    vi.useFakeTimers();
    try {
      const { queryClient, wrapper } = createWrapper();
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
      const { result, unmount } = renderHook(
        () => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID),
        { wrapper }
      );
      const status = (value: string) => {
        const subscribeCb = capturedSubscribeCallback as (status: string) => void;
        act(() => subscribeCb(value));
      };
      const bothKeys = [
        [{ queryKey: ['bracket-data', BRACKET_ID] }],
        [{ queryKey: ['bracket-info', BRACKET_ID] }],
      ];
      expect(invalidateSpy).not.toHaveBeenCalled();

      status('SUBSCRIBED');
      // Exactly these two: no other bracket's data is touched.
      expect(invalidateSpy.mock.calls).toEqual(bothKeys);

      status('CHANNEL_ERROR');
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(supabase.channel).toHaveBeenCalledTimes(2);
      expect(invalidateSpy).toHaveBeenCalledTimes(2);

      status('SUBSCRIBED');
      expect(invalidateSpy.mock.calls).toEqual([...bothKeys, ...bothKeys]);

      // A connection is not a score change, so nothing is announced.
      act(() => {
        vi.advanceTimersByTime(5000);
      });
      expect(mockToast).not.toHaveBeenCalled();
      expect(result.current.lastUpdate).toBeNull();

      mockRemoveChannel.mockClear();
      unmount();
      expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('calls supabase.removeChannel on unmount', async () => {
    const { wrapper } = createWrapper();
    const { unmount } = renderHook(() => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID), {
      wrapper,
    });
    await waitFor(() => expect(supabase.channel).toHaveBeenCalled());
    unmount();
    expect(mockRemoveChannel).toHaveBeenCalledWith(mockChannel);
  });

  it('updates lastUpdate timestamp when event fires', async () => {
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useBracketsManagerRealtime(BRACKET_ID, STAGE_ID), {
      wrapper,
    });
    await waitFor(() => expect(capturedPayloadCallback).not.toBeNull());
    const payloadCb = capturedPayloadCallback as (payload: unknown) => void;
    expect(result.current.lastUpdate).toBeNull();

    act(() => {
      payloadCb({ eventType: 'UPDATE', new: { id: 1 } });
    });

    await waitFor(() => expect(result.current.lastUpdate).toBeInstanceOf(Date));
  });

  it('subscribes with the fetched stage id when none is provided', async () => {
    mockFromSingle.mockResolvedValue({ data: { id: 77 }, error: null });
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useBracketsManagerRealtime(BRACKET_ID), { wrapper });

    expect(result.current.stageId).toBeNull();
    await waitFor(() => expect(result.current.stageId).toBe(77));
    await waitFor(() =>
      expect(mockChannel.on).toHaveBeenCalledWith(
        'postgres_changes',
        expect.objectContaining({ filter: 'stage_id=eq.77' }),
        expect.any(Function)
      )
    );
  });

  it('follows a new provided stage id and subscribes to it', async () => {
    const { wrapper } = createWrapper();
    const { result, rerender } = renderHook(
      ({ stage }: { stage: number }) => useBracketsManagerRealtime(BRACKET_ID, stage),
      { wrapper, initialProps: { stage: STAGE_ID } }
    );
    expect(result.current.stageId).toBe(STAGE_ID);

    rerender({ stage: 43 });

    expect(result.current.stageId).toBe(43);
    await waitFor(() =>
      expect(mockChannel.on).toHaveBeenCalledWith(
        'postgres_changes',
        expect.objectContaining({ filter: 'stage_id=eq.43' }),
        expect.any(Function)
      )
    );
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('gives two subscriptions to one bracket different channel names in the same millisecond', () => {
    // The playoff page and the bracket view both watch the same bracket. With
    // one shared name, supabase.channel() returned the channel that had already
    // subscribed, adding listeners threw, and the page showed "Failed to load".
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);
    try {
      const { wrapper } = createWrapper();
      renderHook(
        () => {
          useBracketsManagerRealtime(BRACKET_ID, STAGE_ID);
          useBracketsManagerRealtime(BRACKET_ID, STAGE_ID);
        },
        { wrapper }
      );

      const names = vi.mocked(supabase.channel).mock.calls.map(([name]) => name);
      expect(names).toHaveLength(2);
      expect(names[0]).toMatch(new RegExp(`^bracket-matches-${BRACKET_ID}-${STAGE_ID}-`));
      expect(names[0]).not.toBe(names[1]);
    } finally {
      nowSpy.mockRestore();
    }
  });
});
