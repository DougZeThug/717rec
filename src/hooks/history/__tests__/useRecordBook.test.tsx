import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecordBookSource } from '@/utils/history/recordBook';

const mockUseCareerRankings = vi.fn();

vi.mock('@/hooks/useCareerRankings', () => ({
  useCareerRankings: (options: unknown) => mockUseCareerRankings(options),
}));

vi.mock('@/services/history/RecordBookService', () => ({
  fetchRecordBookSource: vi.fn(),
}));

import { fetchRecordBookSource } from '@/services/history/RecordBookService';

import { useRecordBook } from '../useRecordBook';

// One finished season: Bag Dads won the title and beat Corn Stars twice.
const source: RecordBookSource = {
  seasons: [
    {
      id: 's1',
      name: 'Fall 2025',
      startDate: '2025-09-01',
      endDate: '2025-12-01',
      isActive: false,
      playoffsActive: false,
    },
  ],
  teams: [
    { id: 'a', name: 'Bag Dads' },
    { id: 'b', name: 'Corn Stars' },
  ],
  seasonStats: [
    {
      teamId: 'a',
      seasonId: 's1',
      champion: true,
      powerScore: 0.7,
      matchWins: 2,
      matchLosses: 0,
      divisionName: 'Competitive',
      gameWins: 0,
      gameLosses: 0,
    },
    {
      teamId: 'b',
      seasonId: 's1',
      champion: false,
      powerScore: 0.4,
      matchWins: 0,
      matchLosses: 2,
      divisionName: 'Competitive',
      gameWins: 0,
      gameLosses: 0,
    },
  ],
  regularMatches: [
    {
      id: 'm1',
      seasonId: 's1',
      date: '2025-09-10T19:00:00Z',
      team1Id: 'a',
      team2Id: 'b',
      winnerId: 'a',
    },
    {
      id: 'm2',
      seasonId: 's1',
      date: '2025-09-17T19:00:00Z',
      team1Id: 'b',
      team2Id: 'a',
      winnerId: 'a',
    },
  ],
  playoffMatches: [],
  brackets: [],
};

// Only the fields the Record Book reads from a career ranking.
const ranking = (teamId: string, careerMatchWins: number, careerMatchLosses: number) => ({
  teamId,
  careerMatchWins,
  careerMatchLosses,
});

const careerState = (overrides: Record<string, unknown> = {}) => ({
  data: undefined,
  isLoading: false,
  isError: false,
  refetch: vi.fn(() => Promise.resolve()),
  ...overrides,
});

let queryClient: QueryClient;
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

describe('useRecordBook', () => {
  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockUseCareerRankings.mockReturnValue(careerState());
    vi.mocked(fetchRecordBookSource).mockResolvedValue(source);
  });

  it('reads nothing while the section is closed', () => {
    // The career rankings report loading while their team list loads, even
    // when held back; a closed section must not show a spinner for it.
    mockUseCareerRankings.mockReturnValue(careerState({ isLoading: true }));

    const { result } = renderHook(() => useRecordBook(false), { wrapper });

    expect(fetchRecordBookSource).not.toHaveBeenCalled();
    expect(mockUseCareerRankings).toHaveBeenCalledWith({
      includeHidden: true,
      enabled: false,
      tableOnly: true,
    });
    expect(result.current).toMatchObject({
      book: null,
      isLoading: false,
      isError: false,
      careerLoading: false,
      careerError: false,
    });
  });

  it('builds the book once opened, with career wins from the Standings career table read (Hidden teams included)', async () => {
    mockUseCareerRankings.mockReturnValue(
      careerState({ data: [ranking('a', 12, 3), ranking('b', 4, 9)] })
    );

    const { result } = renderHook(() => useRecordBook(true), { wrapper });

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.book).not.toBeNull());

    expect(mockUseCareerRankings).toHaveBeenCalledWith({
      includeHidden: true,
      enabled: true,
      tableOnly: true,
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.book?.careerWins).toEqual({
      value: 12,
      holders: [{ teamId: 'a', teamName: 'Bag Dads', hasPage: true, logoUrl: null, losses: 3 }],
    });
    expect(result.current.book?.titles?.holders.map((holder) => holder.teamName)).toEqual([
      'Bag Dads',
    ]);
    expect(result.current.book?.streak?.value).toBe(2);
  });

  it('shows the other records while the career rankings still load', async () => {
    mockUseCareerRankings.mockReturnValue(careerState({ isLoading: true }));

    const { result } = renderHook(() => useRecordBook(true), { wrapper });

    await waitFor(() => expect(result.current.book).not.toBeNull());
    expect(result.current.careerLoading).toBe(true);
    expect(result.current.book?.careerWins).toBeNull();
    expect(result.current.book?.powerScore?.value).toBe(0.7);
  });

  it('reports a failed first read, and a failed career read on its own', async () => {
    vi.mocked(fetchRecordBookSource).mockRejectedValue(new Error('offline'));
    mockUseCareerRankings.mockReturnValue(careerState({ isError: true }));

    const { result } = renderHook(() => useRecordBook(true), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.book).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.careerError).toBe(true);
  });

  it('keeps the book on screen when a refresh fails', async () => {
    // The career rankings failed a refresh but still hold their last numbers.
    mockUseCareerRankings.mockReturnValue(
      careerState({ data: [ranking('a', 12, 3)], isError: true })
    );

    const { result } = renderHook(() => useRecordBook(true), { wrapper });
    await waitFor(() => expect(result.current.book).not.toBeNull());

    vi.mocked(fetchRecordBookSource).mockRejectedValue(new Error('offline'));
    act(() => {
      result.current.refetch();
    });

    await waitFor(() => expect(queryClient.getQueryState(['record-book'])?.status).toBe('error'));
    expect(result.current.isError).toBe(false);
    expect(result.current.careerError).toBe(false);
    expect(result.current.book?.careerWins?.value).toBe(12);
  });

  it('retries both reads, and a failed career retry does not escape', async () => {
    const careerRefetch = vi.fn().mockRejectedValue(new Error('teams down'));
    mockUseCareerRankings.mockReturnValue(careerState({ refetch: careerRefetch }));

    const { result } = renderHook(() => useRecordBook(true), { wrapper });
    await waitFor(() => expect(result.current.book).not.toBeNull());
    expect(fetchRecordBookSource).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.refetch();
    });

    await waitFor(() => expect(fetchRecordBookSource).toHaveBeenCalledTimes(2));
    expect(careerRefetch).toHaveBeenCalledTimes(1);
    expect(result.current.isError).toBe(false);
  });
});
