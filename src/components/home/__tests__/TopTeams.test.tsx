import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ shouldApplyWinter: false }),
  // Button reads this one.
  useSeasonalThemeBase: () => ({ isWinterTheme: false }),
}));
vi.mock('@/hooks/useTeamBadges', () => ({
  useAllTeamBadges: () => ({ data: undefined }),
  useTeamBadges: () => ({ data: [], isLoading: false, error: null }),
}));
// Embla needs ResizeObserver, which jsdom lacks.
vi.mock('@/components/ui/carousel', () => ({
  Carousel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CarouselContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CarouselItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import TopTeams from '../TopTeams';

const renderTopTeams = (props: Partial<React.ComponentProps<typeof TopTeams>> = {}) =>
  render(
    <MemoryRouter>
      <TopTeams teams={[]} {...props} />
    </MemoryRouter>
  );

describe('TopTeams error state', () => {
  it('renders a retryable error state when error is set', () => {
    renderTopTeams({ error: new Error('boom'), onRetry: vi.fn() });
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/couldn't load the top teams/i)).toBeInTheDocument();
    // Should not fall through to the "no teams ranked" empty state.
    expect(screen.queryByText('No Teams Ranked Yet')).not.toBeInTheDocument();
  });

  it('calls onRetry when the retry button is clicked', async () => {
    const onRetry = vi.fn();
    renderTopTeams({ error: new Error('boom'), onRetry });
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows the empty state (not an error) when there is no error and no teams', () => {
    renderTopTeams();
    expect(screen.getByText('No Teams Ranked Yet')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('TopTeams quiet paper look', () => {
  const teams = [
    { id: 't1', name: 'Aces High', wins: 7, losses: 1, power_score: 88.4 },
    { id: 't2', name: 'Bag Daddies', wins: 6, losses: 2, power_score: 84.1 },
  ];

  it('draws a ruled section with a View all link and a link per team', () => {
    renderTopTeams({ teams });
    expect(screen.getByRole('heading', { name: 'Top Teams' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view all/i })).toHaveAttribute('href', '/teams');
    // Each team is in the phone row and the desktop grid.
    const aceLinks = screen.getAllByRole('link', { name: /aces high/i });
    expect(aceLinks).toHaveLength(2);
    aceLinks.forEach((link) => expect(link).toHaveAttribute('href', '/teams/aces-high'));
    expect(document.querySelector('.paper-section')).not.toBeNull();
    expect(document.querySelector('[class*="bg-gradient"]')).toBeNull();
  });
});
