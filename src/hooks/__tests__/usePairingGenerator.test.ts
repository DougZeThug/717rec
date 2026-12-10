import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useToast } from '@/hooks/useToast';
import { fetchSeasonHistoryForTeams } from '@/services/matches/SchedulingHistoryService';
import { AlgorithmConfig, PairingResult, TimeBlockTeamsMap } from '@/types/autoSchedule';
import { mockDate, mockPairings, mockTimeBlockTeams } from '@/utils/test/autoSchedule/mockData';

import { usePairingGenerator } from '../scheduling/usePairingGenerator';
import { scheduleDualBlockPairings } from '../scheduling/utils/dualBlockScheduler';

// Mock useTeamsMap (uses react-query internally)
vi.mock('../teams', () => ({
  useTeamsMap: () => ({
    teams: {},
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

// Mock match history service
vi.mock('@/services/matches/SchedulingHistoryService', () => ({
  fetchSeasonHistoryForTeams: vi.fn().mockResolvedValue([]),
}));

// Mock the pairing schedulers - must use vi.hoisted so the variable is defined when vi.mock factory runs
const mockScheduleStandardPairings = vi.hoisted(() => vi.fn());
vi.mock('../scheduling/utils/standardPairing', () => ({
  scheduleStandardPairings: (
    timeBlockTeams: TimeBlockTeamsMap,
    config: AlgorithmConfig,
    historyPairs: [string, string][]
  ) => mockScheduleStandardPairings(timeBlockTeams, config, historyPairs),
}));

vi.mock('../scheduling/utils/dualBlockScheduler', () => ({
  scheduleDualBlockPairings: vi.fn().mockResolvedValue({
    pairings: {},
    unmatchedTeamIds: [],
    diagnostics: { relaxationApplied: 0, repairAttempted: false, constraintsRelaxed: [] },
  }),
}));

vi.mock('@/hooks/useToast', () => ({
  useToast: vi.fn(),
}));

vi.mock('@/utils/logger', () => ({
  errorLog: vi.fn(),
  scheduleLog: vi.fn(),
}));

vi.mock('@/utils/dateNormalization', () => ({
  normalizeDate: vi.fn((d: Date) => d.toISOString()),
}));

const mockUseToast = vi.mocked(useToast);

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: queryClient }, children);
  return Wrapper;
};

describe('usePairingGenerator', () => {
  beforeEach(() => {
    vi.resetAllMocks();

    const mockToast = {
      toast: vi.fn(),
      dismiss: vi.fn(),
      toasts: [],
    } as unknown as ReturnType<typeof useToast>;
    mockUseToast.mockReturnValue(mockToast);

    // Re-setup mocks cleared by vi.resetAllMocks()
    vi.mocked(fetchSeasonHistoryForTeams).mockResolvedValue([]);

    // Default: return mock pairings
    mockScheduleStandardPairings.mockResolvedValue({
      pairings: mockPairings,
      unmatchedTeamIds: [],
    });
  });

  it('should initialize with empty state', () => {
    const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });

    expect(result.current.isGenerating).toBe(false);
    expect(result.current.generatedPairings).toEqual({});
    expect(Object.keys(result.current)).toContain('generateMatchPairings');
  });

  it('should generate pairings for valid time blocks', async () => {
    const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });

    let pairings: PairingResult | null = null as PairingResult | null;
    await act(async () => {
      pairings = await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams);
    });

    expect(result.current.isGenerating).toBe(false);

    // Should have pairings result
    expect(pairings).not.toBeNull();
    expect(pairings).toHaveProperty('pairings');
    expect(pairings).toHaveProperty('unmatchedTeamIds');

    if (pairings) {
      // Should have pairings for each time block
      expect(pairings.pairings).toHaveProperty('6:30');
      expect(pairings.pairings).toHaveProperty('7:30');
      expect(pairings.pairings).toHaveProperty('8:30');

      // Time blocks with teams should have pairings
      expect(pairings.pairings['6:30']).toHaveLength(1);
      expect(pairings.pairings['7:30']).toHaveLength(1);
      expect(pairings.pairings['8:30']).toHaveLength(0);

      // Pairings should have the expected properties
      const firstPairing = pairings.pairings['6:30'][0];
      expect(firstPairing).toHaveProperty('team1');
      expect(firstPairing).toHaveProperty('team2');
      expect(firstPairing).toHaveProperty('compatibilityScore');
      expect(firstPairing).toHaveProperty('hasPlayedBefore');
    }
  });

  it('should handle odd number of teams in a block', async () => {
    const oddPairings = {
      '6:30': [mockPairings['6:30'][0]], // 1 pair from 3 teams
      '7:30': [mockPairings['7:30'][0]], // 1 pair
      '8:30': [],
    };
    mockScheduleStandardPairings.mockResolvedValueOnce({
      pairings: oddPairings,
      unmatchedTeamIds: ['team3'],
    });

    const oddBlocksData = {
      ...mockTimeBlockTeams,
      '6:30': [...mockTimeBlockTeams['6:30'], mockTimeBlockTeams['7:30'][0]], // 3 teams (odd)
    };

    const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });

    let pairings: PairingResult | null = null as PairingResult | null;
    await act(async () => {
      pairings = await result.current.generateMatchPairings(mockDate, oddBlocksData);
    });

    // Should still generate some pairings
    expect(pairings).not.toBeNull();
    if (pairings) {
      expect(pairings.pairings['6:30'].length).toBe(1); // Can only pair 2 of the 3 teams
      expect(pairings.pairings['7:30'].length).toBe(1); // Still pairs the 2 teams in this block
    }
  });

  it('hands the season history it fetched to the standard pairing step', async () => {
    const history: [string, string][] = [
      ['team1', 'team2'],
      ['team4', 'team3'],
    ];
    vi.mocked(fetchSeasonHistoryForTeams).mockResolvedValue(history);

    const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams);
    });

    // Asked once, for every team in every block.
    expect(fetchSeasonHistoryForTeams).toHaveBeenCalledTimes(1);
    expect(fetchSeasonHistoryForTeams).toHaveBeenCalledWith(['team1', 'team2', 'team3', 'team4']);
    // The same pairs come out as the third argument, with no change.
    expect(mockScheduleStandardPairings).toHaveBeenCalledTimes(1);
    expect(mockScheduleStandardPairings).toHaveBeenCalledWith(mockTimeBlockTeams, {}, history);
  });

  it('should handle errors during pairing generation', async () => {
    mockScheduleStandardPairings.mockRejectedValueOnce(new Error('Calculation error'));

    const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });
    const mockToast = mockUseToast().toast;

    let pairings: PairingResult | null = null as PairingResult | null;
    await act(async () => {
      pairings = await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams);
    });

    // Should show error toast
    expect(mockToast).toHaveBeenCalledWith({
      title: "Couldn't generate match pairings",
      description: 'Something went wrong. Please try again.',
      variant: 'destructive',
    });

    // Exactly one toast: the screen relies on this and adds no toast of its own on null
    expect(mockToast).toHaveBeenCalledTimes(1);

    // Should return null on error
    expect(pairings).toBeNull();
  });

  describe('when the rematch history cannot be loaded', () => {
    const WARNING = {
      title: 'Heads up',
      description: 'Rematch history could not be loaded; pairings may repeat opponents',
    };

    it('shows one Warning toast and still generates with an empty history', async () => {
      vi.mocked(fetchSeasonHistoryForTeams).mockRejectedValue(new Error('history read failed'));

      const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });
      const mockToast = mockUseToast().toast;

      let pairings: PairingResult | null = null as PairingResult | null;
      await act(async () => {
        pairings = await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams);
      });

      // Exactly one toast, the default (not red) kind, with the approved wording.
      expect(mockToast).toHaveBeenCalledTimes(1);
      expect(mockToast).toHaveBeenCalledWith(WARNING);
      expect(mockToast).not.toHaveBeenCalledWith(
        expect.objectContaining({ title: expect.stringMatching(/^Couldn't/) })
      );
      // Generation goes on, with no history, same as before this warning existed.
      expect(pairings).not.toBeNull();
      expect(mockScheduleStandardPairings).toHaveBeenCalledTimes(1);
      expect(mockScheduleStandardPairings).toHaveBeenCalledWith(mockTimeBlockTeams, {}, []);
    });

    it('shows one Warning toast in Dual Match Mode and still generates', async () => {
      vi.mocked(fetchSeasonHistoryForTeams).mockRejectedValue(new Error('history read failed'));
      vi.mocked(scheduleDualBlockPairings).mockResolvedValue({
        pairings: {},
        unmatchedTeamIds: [],
        diagnostics: { relaxationApplied: 0, repairAttempted: false, constraintsRelaxed: [] },
      });

      const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });
      const mockToast = mockUseToast().toast;

      let pairings: PairingResult | null = null as PairingResult | null;
      await act(async () => {
        pairings = await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams, {
          dualMatchMode: true,
        });
      });

      expect(mockToast).toHaveBeenCalledTimes(1);
      expect(mockToast).toHaveBeenCalledWith(WARNING);
      expect(pairings).not.toBeNull();
      expect(scheduleDualBlockPairings).toHaveBeenCalledTimes(1);
      expect(vi.mocked(scheduleDualBlockPairings).mock.calls[0][3]).toEqual([]);
    });

    it('shows no toast when the history loads with pairs', async () => {
      vi.mocked(fetchSeasonHistoryForTeams).mockResolvedValue([['team1', 'team2']]);

      const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });
      const mockToast = mockUseToast().toast;

      await act(async () => {
        await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams);
      });

      expect(mockToast).not.toHaveBeenCalled();
    });

    it('shows no toast when the history loads empty (a new season)', async () => {
      vi.mocked(fetchSeasonHistoryForTeams).mockResolvedValue([]);

      const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });
      const mockToast = mockUseToast().toast;

      await act(async () => {
        await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams);
      });

      expect(mockToast).not.toHaveBeenCalled();
    });

    it('shows the warning and then the error toast when the scheduler also fails', async () => {
      vi.mocked(fetchSeasonHistoryForTeams).mockRejectedValue(new Error('history read failed'));
      mockScheduleStandardPairings.mockRejectedValueOnce(new Error('Calculation error'));

      const { result } = renderHook(() => usePairingGenerator(), { wrapper: createWrapper() });
      const mockToast = mockUseToast().toast;

      let pairings: PairingResult | null = null as PairingResult | null;
      await act(async () => {
        pairings = await result.current.generateMatchPairings(mockDate, mockTimeBlockTeams);
      });

      expect(pairings).toBeNull();
      expect(mockToast).toHaveBeenCalledTimes(2);
      expect(mockToast).toHaveBeenNthCalledWith(1, WARNING);
      expect(mockToast).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          title: expect.stringMatching(/^Couldn't/),
          variant: 'destructive',
        })
      );
    });
  });
});
