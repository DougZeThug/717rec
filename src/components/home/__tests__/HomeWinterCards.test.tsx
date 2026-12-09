import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { RecapEditionWithVersion } from '@/services/recapEditions/RecapEditionService';
import type { WeeklyPowerScoreTrend } from '@/types/powerScoreSnapshot';

// The homepage cards have a paper look and a winter look. The other test files
// cover the paper look. This file covers the winter look, which must stay as
// it was before the paper work.
vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ shouldApplyWinter: true, isWinterTheme: true }),
  useSeasonalThemeBase: () => ({ isWinterTheme: true }),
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

import ContactCard from '../ContactCard';
import PublishedRecapCard from '../PublishedRecapCard';
import TeamOfTheWeekCard from '../TeamOfTheWeekCard';
import TopTeams from '../TopTeams';
import WeeklyRecapCard from '../WeeklyRecapCard';

const renderInRouter = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

const trend: WeeklyPowerScoreTrend = {
  teamId: 't1',
  teamName: 'Rockets',
  logoUrl: undefined,
  division: 'East',
  delta: 4.2,
  percentChange: 6.5,
  previousScore: 1234,
  currentScore: 1276,
  currentWeek: 7,
  previousWeek: 6,
};

describe('homepage cards in the winter theme', () => {
  it('keeps the winter contact card with its link and anchor', () => {
    const { container } = renderInRouter(<ContactCard />);

    expect(screen.getByRole('link', { name: /send us a message/i })).toHaveAttribute(
      'href',
      '/contact'
    );
    expect(container.querySelector('#contact-panel')).not.toBeNull();
    expect(container.querySelector('.paper-section')).toBeNull();
  });

  it('keeps the winter published recap card', () => {
    const edition = {
      edition: { id: 'e-1', status: 'published' },
      version: { id: 'v-1', headline: 'Corn Stars stay top', caption: 'Week 6 recap.' },
      facts: { seasonSlug: 'fall-2026', weekNumber: 6 },
    } as unknown as RecapEditionWithVersion;
    const { container } = renderInRouter(<PublishedRecapCard edition={edition} />);

    expect(screen.getByText('Corn Stars stay top')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read the full recap' })).toHaveAttribute(
      'href',
      '/recap/fall-2026/week-6'
    );
    expect(container.querySelector('.paper-section')).toBeNull();
  });

  it('keeps the winter weekly recap card', () => {
    const data = {
      weekNumber: 7,
      mode: 'regular' as const,
      upsets: [],
      hotStreaks: [],
      hasData: true,
    };
    const { container } = renderInRouter(<WeeklyRecapCard data={data} risers={[trend]} />);

    expect(screen.getByText('Weekly Recap')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /rockets/i })).toHaveAttribute(
      'href',
      '/teams/rockets'
    );
    expect(container.querySelector('.winter-card-full')).not.toBeNull();
    expect(container.querySelector('.paper-section')).toBeNull();
  });

  it('keeps the winter Team of the Week card', () => {
    const { container } = renderInRouter(<TeamOfTheWeekCard weekNumber={7} trend={trend} />);

    expect(screen.getByText('Team of the Week')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /rockets/i })).toHaveAttribute(
      'href',
      '/teams/rockets'
    );
    expect(screen.getByText('+4.2')).toBeInTheDocument();
    expect(screen.getByText('+6.5%')).toBeInTheDocument();
    expect(container.querySelector('.team-of-week-card')).not.toBeNull();
  });

  it('keeps the winter Top Teams carousel and grid', () => {
    const teams = [
      { id: 't1', name: 'Aces High', wins: 7, losses: 1, power_score: 88.4 },
      { id: 't2', name: 'Bag Daddies', wins: 6, losses: 2, power_score: 84.1 },
    ];
    const { container } = renderInRouter(
      <TopTeams teams={teams as React.ComponentProps<typeof TopTeams>['teams']} />
    );

    expect(screen.getByText('Top Teams')).toBeInTheDocument();
    // Each team shows in the phone carousel and in the desktop grid.
    expect(screen.getAllByText('Aces High').length).toBeGreaterThanOrEqual(2);
    expect(container.querySelector('#top-teams-section')).not.toBeNull();
    expect(container.querySelector('.paper-section')).toBeNull();
  });
});
