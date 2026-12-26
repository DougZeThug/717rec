import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { STAGES, mockToast, mockChannel, mockRemoveChannel, mockFetchGroupsAndMatches } = vi.hoisted(
  () => ({
    /** The stage id of each bracket. */
    STAGES: { A: 1, B: 2 } as Record<string, number>,
    mockToast: vi.fn(),
    mockChannel: vi.fn(),
    mockRemoveChannel: vi.fn(),
    mockFetchGroupsAndMatches: vi.fn(),
  })
);

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { channel: mockChannel, removeChannel: mockRemoveChannel },
}));
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ toast: mockToast }) }));
vi.mock('@/utils/logger', () => ({
  authLog: vi.fn(),
  bracketLog: vi.fn(),
  debugLog: vi.fn(),
  errorLog: vi.fn(),
  log: vi.fn(),
}));
vi.mock('@/services/auth/AuthService', () => ({ setRealtimeAuth: vi.fn() }));
vi.mock('@/services/brackets/read/BracketStageService', () => ({
  fetchStageIdByTournament: (bracketId: string) => Promise.resolve(STAGES[bracketId]),
}));
vi.mock('@/services/brackets/BracketReadService', () => ({
  fetchBracketWithDivision: (id: string) =>
    Promise.resolve({ id, title: id, uses_brackets_manager: true, divisions: null }),
  fetchStageAndParticipants: (id: string) =>
    Promise.resolve({ stages: [{ id: STAGES[id], type: 'double_elimination' }], participants: [] }),
  fetchGroupsAndMatches: mockFetchGroupsAndMatches,
  fetchTeamsByIds: () => Promise.resolve([]),
}));

import { __resetBracketRealtimeCoalescerForTests } from '../bracketRealtimeCoalescer';
import { useBracketData } from '../useBracketData';
import { useBracketsManagerRealtime } from '../useBracketsManagerRealtime';

/**
 * Closing a bracket closes its realtime channel, so a score entered while it is
 * closed sends no event. These tests open it again with the same cache.
 */
const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** The score the database holds, by stage. */
let serverScores: Record<number, number>;

interface Channel {
  status: (status: string) => void;
  event: () => void;
}
let channels: Channel[];

/** How many times this bracket's matches were read. */
const reads = (bracketId: string) =>
  mockFetchGroupsAndMatches.mock.calls.filter(([stageId]) => stageId === STAGES[bracketId]).length;

const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

const sendStatus = async (channel: Channel, status: string) => {
  act(() => channel.status(status));
  await wait(10);
};

const lastChannel = () => channels[channels.length - 1];

describe('opening a bracket again', () => {
  let queryClient: QueryClient;

  const open = (bracketId: string) =>
    renderHook(
      () => {
        const { data, isError } = useBracketData(bracketId);
        useBracketsManagerRealtime(bracketId);
        return { score: data?.matches[0].team1Score, isError };
      },
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        ),
      }
    );

  /** Reads bracket A at 5, closes it, and has the score become 21 meanwhile. */
  const openCloseAndScore = async (closedFor: number) => {
    const first = open('A');
    await wait(10);
    await sendStatus(lastChannel(), 'SUBSCRIBED');
    expect(first.result.current.score).toBe(5);
    first.unmount();

    serverScores[STAGES.A] = 21;
    await wait(closedFor);
    mockFetchGroupsAndMatches.mockClear();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    __resetBracketRealtimeCoalescerForTests();
    queryClient = new QueryClient();
    serverScores = { [STAGES.A]: 5, [STAGES.B]: 7 };
    channels = [];
    mockChannel.mockImplementation(() => {
      const entry: Channel = { status: vi.fn(), event: vi.fn() };
      const channel = {
        on: (_type: string, _filter: unknown, onEvent: (payload: unknown) => void) => {
          entry.event = () => onEvent({ eventType: 'UPDATE' });
          return channel;
        },
        subscribe: (onStatus: (status: string) => void) => {
          entry.status = onStatus;
          return channel;
        },
      };
      channels.push(entry);
      return channel;
    });
    mockFetchGroupsAndMatches.mockImplementation((stageId: number) =>
      Promise.resolve({
        groups: [],
        rounds: [],
        matches: [{ id: stageId, opponent1_score: serverScores[stageId], status: 4 }],
      })
    );
  });

  afterEach(() => {
    queryClient.clear();
    vi.useRealTimers();
  });

  it('shows the new score inside a minute, once the channel is open, with no toast', async () => {
    await openCloseAndScore(20 * SECOND);

    const { result } = open('A');
    await wait(10);
    await sendStatus(lastChannel(), 'SUBSCRIBED');

    expect(result.current.score).toBe(21);
    expect(reads('A')).toBe(1);
    await wait(10 * SECOND);
    expect(mockToast).not.toHaveBeenCalled();
  });

  it.each([2, 3])(
    'shows the new score after %i minutes even if the channel never opens',
    async (minutes) => {
      await openCloseAndScore(minutes * MINUTE);

      const { result } = open('A');
      // The held score first, not an empty page, then the fresh one.
      expect(result.current.score).toBe(5);
      await wait(10);

      expect(result.current.score).toBe(21);
      expect(reads('A')).toBe(1);
    }
  );

  // The limit of the fix: fresh enough to skip the read on opening, and no
  // connection to ask for one.
  it('still shows the held score inside a minute if the channel never opens', async () => {
    await openCloseAndScore(20 * SECOND);

    const { result } = open('A');
    await wait(10);

    expect(result.current.score).toBe(5);
    expect(reads('A')).toBe(0);
  });

  it('leaves another bracket in the cache alone', async () => {
    const other = open('B');
    await wait(10);
    other.unmount();
    serverScores[STAGES.B] = 21;
    await openCloseAndScore(20 * SECOND);

    const { result } = open('A');
    await wait(10);
    await sendStatus(lastChannel(), 'SUBSCRIBED');

    expect(result.current.score).toBe(21);
    expect(reads('B')).toBe(0);
    const heldB = queryClient.getQueryState<{ matches: { team1Score: number }[] }>([
      'bracket-data',
      'B',
    ]);
    expect(heldB?.data?.matches[0].team1Score).toBe(7);
    expect(heldB?.isInvalidated).toBe(false);
  });

  it('reads once and then stays quiet: no loop, no polling, nothing after closing', async () => {
    await openCloseAndScore(20 * SECOND);
    mockChannel.mockClear();

    const { result, rerender, unmount } = open('A');
    await wait(10);
    const channel = lastChannel();
    await sendStatus(channel, 'SUBSCRIBED');
    expect(reads('A')).toBe(1);

    for (let i = 0; i < 5; i++) rerender();
    await wait(10 * MINUTE);
    expect(result.current.score).toBe(21);
    expect(mockChannel).toHaveBeenCalledTimes(1);
    expect(reads('A')).toBe(1);

    unmount();
    await sendStatus(channel, 'SUBSCRIBED');
    await wait(MINUTE);
    expect(reads('A')).toBe(1);
  });

  it('keeps the held score when the read fails, and recovers on the next connection', async () => {
    await openCloseAndScore(20 * SECOND);
    const { result } = open('A');
    await wait(10);

    const answer = mockFetchGroupsAndMatches.getMockImplementation() as () => unknown;
    mockFetchGroupsAndMatches.mockImplementation(() => Promise.reject(new Error('offline')));
    await sendStatus(lastChannel(), 'SUBSCRIBED');
    await wait(10 * SECOND);
    // One read and its two retries.
    expect(reads('A')).toBe(3);
    expect(result.current).toEqual({ score: 5, isError: true });

    mockFetchGroupsAndMatches.mockImplementation(answer);
    const before = channels.length;
    await sendStatus(lastChannel(), 'CHANNEL_ERROR');
    await wait(2 * SECOND);
    expect(channels).toHaveLength(before + 1);
    await sendStatus(lastChannel(), 'SUBSCRIBED');

    expect(result.current).toEqual({ score: 21, isError: false });
    expect(mockToast).not.toHaveBeenCalled();
  });

  it('still gives one toast for the scores of one save after that', async () => {
    await openCloseAndScore(20 * SECOND);
    const { result } = open('A');
    await wait(10);
    await sendStatus(lastChannel(), 'SUBSCRIBED');
    expect(result.current.score).toBe(21);

    serverScores[STAGES.A] = 22;
    act(() => {
      for (let i = 0; i < 4; i++) lastChannel().event();
    });
    await wait(2 * SECOND);

    expect(result.current.score).toBe(22);
    expect(mockToast).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Bracket updated' }));
  });
});
