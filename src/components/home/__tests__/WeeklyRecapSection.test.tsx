import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecapEditionWithVersion } from '@/services/recapEditions/RecapEditionService';

const mocks = vi.hoisted(() => ({
  published: null as unknown,
  activeSeason: { data: null as unknown, isPending: false, isError: false },
  recap: {
    data: null as unknown,
    isError: false,
  },
}));

// What useWeeklyRecap hands back: the automatic recap for the latest week.
const automaticRecap = (weekNumber: number | null, mode = 'regular', hasData = true) => ({
  weekNumber,
  mode,
  upsets: [],
  hotStreaks: [],
  hasData,
});

vi.mock('@/hooks/useRecapEditions', () => ({
  usePublishedRecapEdition: () => ({ data: mocks.published, isLoading: false }),
}));
vi.mock('@/hooks/useSeasons', () => ({
  useActiveSeason: () => mocks.activeSeason,
}));
vi.mock('@/hooks/useWeeklyRecap', () => ({
  useWeeklyRecap: () => ({
    data: mocks.recap.data,
    isLoading: false,
    isError: mocks.recap.isError,
    error: mocks.recap.isError ? new Error('Network down') : null,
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
    mocks.recap = { data: automaticRecap(8), isError: false };
  });

  it("shows the active season's published edition", () => {
    mocks.published = edition('s-fall', 8);
    renderSection();

    expect(screen.getByText('Week 8 headline')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.queryByText(/Automatic recap/)).not.toBeInTheDocument();
  });

  // The newest published week stays until the league publishes the next one.
  it("keeps the season's newest edition after a later week has a final match", () => {
    mocks.published = edition('s-fall', 7);
    renderSection();

    expect(screen.getByText('Week 7 headline')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.queryByText(/Automatic recap/)).not.toBeInTheDocument();
  });

  // fetchWeeklyRecap hides a failed read: it hands back an empty recap with no
  // week. The edition must not depend on it.
  it('shows the edition when the automatic recap read failed', () => {
    mocks.published = edition('s-fall', 7);
    mocks.recap = { data: automaticRecap(null, 'regular', false), isError: false };
    renderSection();

    expect(screen.getByText('Week 7 headline')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
  });

  it('shows the edition when the automatic recap query reports an error', () => {
    mocks.published = edition('s-fall', 7);
    mocks.recap = { data: undefined, isError: true };
    renderSection();

    expect(screen.getByText('Week 7 headline')).toBeInTheDocument();
    expect(screen.queryByText(/try again/i)).not.toBeInTheDocument();
  });

  // In the playoffs the automatic recap describes the bracket and has no week.
  it('shows the edition through the playoffs', () => {
    mocks.published = edition('s-fall', 12);
    mocks.recap = { data: automaticRecap(null, 'playoffs'), isError: false };
    renderSection();

    expect(screen.getByText('Week 12 headline')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.queryByText(/Automatic recap/)).not.toBeInTheDocument();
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
    mocks.recap = { data: automaticRecap(null, 'regular', false), isError: false };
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
