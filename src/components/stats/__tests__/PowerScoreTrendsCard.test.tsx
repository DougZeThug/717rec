import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PowerScoreTrend } from '@/types/powerScoreTrends';

const trend = {
  teamId: 't1',
  teamName: 'Bag Bandits',
  logoUrl: null,
  division: 'Competitive',
  currentScore: 71.2,
  delta: 3.1,
  currentWeek: 5,
  previousWeek: 4,
} as unknown as PowerScoreTrend;

vi.mock('@/hooks/usePowerScoreTrends', () => ({
  usePowerScoreTrends: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/hooks/useWeeklyPowerScoreTrends', () => ({
  useWeeklyPowerScoreTrends: () => ({ data: { hasData: true, trends: [trend] }, isLoading: false }),
}));

import PowerScoreTrendsCard from '../PowerScoreTrendsCard';

describe('PowerScoreTrendsCard', () => {
  it('shows the initials of a team with no logo, not a gap', () => {
    render(<PowerScoreTrendsCard />);

    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    expect(screen.getByText('BB')).toBeInTheDocument();
  });
});
