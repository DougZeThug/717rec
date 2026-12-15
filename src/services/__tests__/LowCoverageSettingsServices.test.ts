import { afterEach, describe, expect, it, vi } from 'vitest';

import { DatabaseError } from '@/types/errors';

const mockFrom = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: (table: string) => mockFrom(table) },
}));

import { TrafficService } from '../traffic/TrafficService';

const pgError = { message: 'failed', code: '42P01', details: null, hint: null };

afterEach(() => vi.resetAllMocks());

describe('TrafficService', () => {
  it('returns ordered rows and empty data', async () => {
    const order = vi.fn().mockResolvedValueOnce({ data: [{ day: '2026-01-01' }], error: null });
    const gte = vi.fn(() => ({ order }));
    mockFrom.mockReturnValue({ select: () => ({ gte }) });
    expect(await TrafficService.fetchDailyTraffic(7)).toEqual([{ day: '2026-01-01' }]);
    expect(mockFrom).toHaveBeenCalledWith('v_daily_traffic');
    expect(order).toHaveBeenCalledWith('day', { ascending: true });

    order.mockResolvedValueOnce({ data: null, error: null });
    expect(await TrafficService.fetchDailyTraffic()).toEqual([]);
  });

  it('throws DatabaseError for query failures', async () => {
    mockFrom.mockReturnValue({
      select: () => ({
        gte: () => ({ order: () => Promise.resolve({ data: null, error: pgError }) }),
      }),
    });
    await expect(TrafficService.fetchDailyTraffic()).rejects.toThrow(DatabaseError);
  });
});
