import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecapEditionWithVersion } from '@/services/recapEditions/RecapEditionService';

const mocks = vi.hoisted(() => ({
  published: null as unknown,
  activeSeason: { data: null as unknown, isPending: false, isError: false },
  recapWeek: 8 as number | null,
}));

vi.mock('@/hooks/useRecapEditions', () => ({
  usePublishedRecapEdition: () => ({ data: mocks.published, isLoading: false }),
}));
vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => mocks.activeSeason,
}));
vi.mock('@/hooks/useWeeklyRecap', () => ({
  useWeeklyRecap: () => ({
    data: {
      weekNumber: mocks.recapWeek,
      mode: 'regular',
      upsets: [],
      hotStreaks: [],
      hasData: true,
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/useWeeklyPowerScoreTrends', () => ({
  useWeeklyPowerScoreTrends: () => ({ data: { trends: [] }, isLoading: false }),
}));
// The automatic card is covered by WeeklyRecapCard.test.tsx.
vi.mock('@/components/home/WeeklyRecapCard', () => ({
  default: ({ data }: { data: { weekNumber: number | null } }) => (
    <p>Automatic recap, week {data.weekNumber}</p>
  ),
}));
vi.mock('@/components/home/WeeklyRecapSkeleton', () => ({
  default: () => <p>Loading recap</p>,
}));

import { WeeklyRecapSection } from '../IndexSections';

const edition = (seasonId: string, week: number, seasonName = 'Fall 2026') =>
  ({
    edition: { id: 'e-1', season_id: seasonId, week_number: week, season_name: seasonName },
    version: { id: 'v-1', headline: `Week ${week} headline`, caption: null },
    facts: { seasonSlug: 'fall-2026', seasonName, weekNumber: week },
  }) as unknown as RecapEditionWithVersion;

const renderSection = () =>
  render(
    <MemoryRouter>
      <WeeklyRecapSection />
    </MemoryRouter>
  );

describe('WeeklyRecapSection: which recap Home shows', () => {
  beforeEach(() => {
    mocks.published = null;
    mocks.activeSeason = { data: { id: 's-fall' }, isPending: false, isError: false };
    mocks.recapWeek = 8;
  });

  it("shows the published edition for this week's recap", () => {
    mocks.published = edition('s-fall', 8);
    renderSection();

    expect(screen.getByText('Week 8 headline')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.queryByText(/Automatic recap/)).not.toBeInTheDocument();
  });

  // A week-7 edition published on Friday stays only until a week-8 match is final.
  it('shows the automatic card once a later week has a final match', () => {
    mocks.published = edition('s-fall', 7);
    renderSection();

    expect(screen.getByText('Automatic recap, week 8')).toBeInTheDocument();
    expect(screen.queryByText('Week 7 headline')).not.toBeInTheDocument();
  });

  it("does not show last season's edition in a new season", () => {
    mocks.published = edition('s-summer', 8, 'Summer 2026');
    renderSection();

    expect(screen.getByText('Automatic recap, week 8')).toBeInTheDocument();
    expect(screen.queryByText(/Summer 2026/)).not.toBeInTheDocument();
  });

  it("keeps last season's final edition in the off-season, dated by season and week", () => {
    mocks.published = edition('s-summer', 12, 'Summer 2026');
    mocks.activeSeason = { data: null, isPending: false, isError: false };
    mocks.recapWeek = null;
    renderSection();

    expect(screen.getByText('Week 12 Recap')).toBeInTheDocument();
    expect(screen.getByText('Summer 2026')).toBeInTheDocument();
    expect(screen.queryByText('Published')).not.toBeInTheDocument();
  });

  it('dates the edition when the active season could not be read', () => {
    mocks.published = edition('s-fall', 7);
    mocks.activeSeason = { data: undefined, isPending: false, isError: true };
    renderSection();

    expect(screen.getByText('Week 7 headline')).toBeInTheDocument();
    expect(screen.getByText('Fall 2026')).toBeInTheDocument();
  });

  it('waits for the active season before choosing', () => {
    mocks.published = edition('s-fall', 7);
    mocks.activeSeason = { data: undefined, isPending: true, isError: false };
    renderSection();

    expect(screen.getByText('Loading recap')).toBeInTheDocument();
    expect(screen.queryByText('Week 7 headline')).not.toBeInTheDocument();
  });
});
