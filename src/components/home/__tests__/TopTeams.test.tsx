import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TeamBadgeEvent } from '@/types/badges';

let mockAllBadges: TeamBadgeEvent[] | undefined;
vi.mock('@/hooks/useTeamBadges', () => ({
  useAllTeamBadges: () => ({ data: mockAllBadges }),
  useTeamBadges: () => ({ data: [], isLoading: false, error: null }),
}));
// Shows which badges each team's square was given.
vi.mock('@/components/badges/TeamBadgeCollection', () => ({
  default: ({
    teamId,
    prefetchedBadges,
  }: {
    teamId: string;
    prefetchedBadges: TeamBadgeEvent[];
  }) => (
    <span data-testid={`badges-${teamId}`}>
      {prefetchedBadges.map((badge) => badge.badge_type).join(', ')}
    </span>
  ),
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

beforeEach(() => {
  mockAllBadges = undefined;
});

describe('TopTeams error state', () => {
  it('says in one quiet line that the top teams could not load', () => {
    renderTopTeams({ error: new Error('boom'), onRetry: vi.fn() });
    expect(screen.getByRole('status')).toHaveTextContent('Top teams couldn’t load.');
    // Not the big red card any more, and no generic second line.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/something went wrong/i)).not.toBeInTheDocument();
    // Should not fall through to the "no teams ranked" empty state.
    expect(screen.queryByText('No teams ranked yet')).not.toBeInTheDocument();
  });

  it('calls onRetry when the retry button is clicked', async () => {
    const onRetry = vi.fn();
    renderTopTeams({ error: new Error('boom'), onRetry });
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('draws nothing (not an error) when there is no error and no teams', () => {
    const { container } = renderTopTeams();
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('TopTeams quiet paper look', () => {
  const teams = [
    { id: 't1', name: 'Aces High', wins: 7, losses: 1, power_score: 88.4 },
    { id: 't2', name: 'Bag Daddies', wins: 6, losses: 2, power_score: 84.1 },
  ];

  it('draws a ruled section with a Standings link and a link per team', () => {
    renderTopTeams({ teams });
    expect(screen.getByRole('heading', { name: 'Top Teams by Power Score' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /standings/i })).toHaveAttribute(
      'href',
      '/stats?view=all'
    );
    // Each team is in the phone row and the desktop grid.
    const aceLinks = screen.getAllByRole('link', { name: /aces high/i });
    expect(aceLinks).toHaveLength(2);
    aceLinks.forEach((link) => expect(link).toHaveAttribute('href', '/teams/aces-high'));
    expect(document.querySelector('.paper-section')).not.toBeNull();
    expect(document.querySelector('[class*="bg-gradient"]')).toBeNull();
  });

  // The order is by Power Score, so the phone row must show it too, not only the record.
  it('shows the Power Score and the record in both layouts, and no score for an unrated team', () => {
    renderTopTeams({
      teams: [...teams, { id: 't3', name: 'New Team', wins: 0, losses: 0, power_score: null }],
    });
    for (const link of screen.getAllByRole('link', { name: /aces high/i })) {
      expect(link).toHaveTextContent('PWR 88.4');
      expect(link).toHaveTextContent('7–1');
    }
    for (const link of screen.getAllByRole('link', { name: /new team/i })) {
      expect(link).not.toHaveTextContent('PWR');
    }
  });

  it('gives each team its own badges on its square, two when it has two', () => {
    const badge = (
      id: string,
      teamId: string,
      badgeType: TeamBadgeEvent['badge_type']
    ): TeamBadgeEvent => ({
      id,
      team_id: teamId,
      badge_type: badgeType,
      season_id: 'season-1',
      awarded_at: '2026-06-15T12:00:00Z',
      metadata: {},
      is_active: true,
      created_at: '2026-06-15T12:00:00Z',
    });
    mockAllBadges = [
      badge('b1', 't1', 'competitive_champion'),
      badge('b2', 't2', 'intermediate_champion'),
      badge('b3', 't1', 'competitive_runner_up'),
    ];

    renderTopTeams({ teams });

    // Only the desktop grid shows badges, so one set per team.
    expect(screen.getByTestId('badges-t1')).toHaveTextContent(
      'competitive_champion, competitive_runner_up'
    );
    expect(screen.getByTestId('badges-t2')).toHaveTextContent('intermediate_champion');
  });

  it('gives a square no badges when the team has none', () => {
    mockAllBadges = [];

    renderTopTeams({ teams });

    expect(screen.getByTestId('badges-t1')).toBeEmptyDOMElement();
    expect(screen.getByTestId('badges-t2')).toBeEmptyDOMElement();
  });
});
