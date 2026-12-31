import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LeagueInsightsData } from '@/hooks/useLeagueInsights';

const mockUseLeagueInsights = vi.hoisted(() => vi.fn());
const mockUseSeasonPhase = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useLeagueInsights', () => ({
  useLeagueInsights: () => mockUseLeagueInsights(),
}));
vi.mock('@/hooks/useInsightsLead', () => ({
  useInsightsLead: () => ({ split: null, isLoading: false }),
}));
vi.mock('@/hooks/scheduling/useSeasonPhase', () => ({
  useSeasonPhase: () => mockUseSeasonPhase(),
}));
// The edition has its own tests; here only when it shows, and with what.
vi.mock('../offseason/OffseasonEdition', () => ({
  default: (props: { phase: string; nextStart: string | null; hasReaderMoved: boolean }) => (
    <p data-moved={props.hasReaderMoved}>
      offseason edition: {props.phase}, {props.nextStart ?? 'no date'}
    </p>
  ),
}));

import LeagueInsightsContainer from '../LeagueInsightsContainer';

const base: LeagueInsightsData = {
  overview: null,
  divisionStrength: [],
  parity: null,
  topPerformers: [],
  activeTeamIds: [],
  isLoading: false,
  error: null,
  refetch: vi.fn(),
};

describe('LeagueInsightsContainer error state', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseLeagueInsights.mockReturnValue({ ...base });
    mockUseSeasonPhase.mockReturnValue({ phase: 'season', nextStart: null, isLoading: false });
  });

  it('renders a retryable error state when the fetch fails', async () => {
    const refetch = vi.fn();
    mockUseLeagueInsights.mockReturnValue({ ...base, error: new Error('boom'), refetch });
    render(<LeagueInsightsContainer />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/could not load league insights/i)).toBeInTheDocument();
    // Must not fall through to the offseason edition.
    expect(screen.queryByText(/offseason edition/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('prefers the loading state over the error state', () => {
    mockUseLeagueInsights.mockReturnValue({ ...base, isLoading: true, error: new Error('boom') });
    render(<LeagueInsightsContainer />);
    expect(screen.getByText('Crunching the numbers...')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('LeagueInsightsContainer season phases', () => {
  const phaseIs = (phase: string, nextStart: string | null = null, isLoading = false) =>
    mockUseSeasonPhase.mockReturnValue({ phase, nextStart, isLoading });

  beforeEach(() => {
    mockUseLeagueInsights.mockReturnValue({ ...base });
  });

  it('tells the edition that the reader moved, also before it was there', async () => {
    phaseIs('unknown', null, true);
    const { rerender } = render(<LeagueInsightsContainer />);
    // Enter on the link that led here, still held down.
    fireEvent.keyDown(document.body, { key: 'Enter', repeat: true });
    phaseIs('between');
    rerender(<LeagueInsightsContainer />);
    expect(await screen.findByText(/offseason edition/)).toHaveAttribute('data-moved', 'false');
    phaseIs('unknown', null, true);
    rerender(<LeagueInsightsContainer />);
    fireEvent.wheel(window);
    phaseIs('between');
    rerender(<LeagueInsightsContainer />);
    expect(await screen.findByText(/offseason edition/)).toHaveAttribute('data-moved', 'true');
  });

  it('shows the edition between seasons and never starts the live reads', async () => {
    phaseIs('between', '2027-01-07');
    render(<LeagueInsightsContainer />);
    expect(await screen.findByText('offseason edition: between, 2027-01-07')).toBeInTheDocument();
    expect(mockUseLeagueInsights).not.toHaveBeenCalled();
  });

  it.each(['season', 'playoffs', 'unknown'])(
    'shows the edition when the live read has no result yet (%s)',
    async (phase) => {
      phaseIs(phase);
      render(<LeagueInsightsContainer />);
      expect(await screen.findByText(`offseason edition: ${phase}, no date`)).toBeInTheDocument();
    }
  );

  it('waits under a named page while the phase loads', () => {
    phaseIs('unknown', null, true);
    render(<LeagueInsightsContainer />);
    expect(screen.getByRole('heading', { level: 1, name: 'League Insights' })).toBeInTheDocument();
    expect(screen.getByText('Crunching the numbers...')).toBeInTheDocument();
    expect(mockUseLeagueInsights).not.toHaveBeenCalled();
  });
});
