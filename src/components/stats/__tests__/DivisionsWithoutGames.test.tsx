import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ phase: vi.fn(), seasons: vi.fn(), data: vi.fn() }));
vi.mock('@/hooks/scheduling/useSeasonPhase', () => ({ useSeasonPhase: () => mocks.phase() }));
vi.mock('@/hooks/useSeasons', () => ({ useHistoricalSeasons: () => mocks.seasons() }));
vi.mock('@/components/history/useSeasonData', () => ({
  useSeasonData: (id: string, enabled: boolean) => mocks.data(id, enabled),
}));

import type { Ranking } from '@/types';

import { OffSeasonStandings } from '../DivisionsWithoutGames';

const RANKINGS = [
  { teamId: 'a', divisionName: 'Recreational' },
  { teamId: 'b', divisionName: 'Competitive' },
  { teamId: 'c', divisionName: 'Competitive' },
] as Ranking[];

const loaded = (data?: unknown) => ({ data, isLoading: false });
const FALL = {
  id: 'fall',
  name: 'Fall 2026',
  start_date: '2026-09-03',
  is_active: false,
  playoffs_active: false,
};
const champion = (team_name: string, division_name: string) => ({
  team_id: team_name,
  team_name,
  division_name,
  champion: true,
  team_logo_url: null,
  team_image_url: null,
});

const renderBlock = () =>
  render(
    <MemoryRouter>
      <OffSeasonStandings rankings={RANKINGS} />
    </MemoryRouter>
  );

describe('OffSeasonStandings', () => {
  beforeEach(() => {
    mocks.phase.mockReturnValue({ phase: 'between', nextStart: '2027-01-07', isLoading: false });
    mocks.seasons.mockReturnValue(loaded([FALL]));
    mocks.data.mockImplementation((id: string) =>
      loaded(
        id === 'fall'
          ? [champion('Mill Foxes', 'Recreational'), champion('Harbor Hawks', 'Competitive')]
          : undefined
      )
    );
  });

  describe('between seasons', () => {
    it('says when the next season starts and leads with the last champions', () => {
      renderBlock();

      expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Between seasons');
      expect(screen.getByText('The next season starts Thursday, January 7.')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Fall 2026 champions');
      const rows = screen.getAllByRole('listitem');
      expect(rows.map((row) => row.textContent)).toEqual([
        expect.stringContaining('CompetitiveHarbor Hawks'),
        expect.stringContaining('RecreationalMill Foxes'),
      ]);
      rows.forEach((row) => expect(row).toHaveClass('min-h-12', 'lg:min-h-16'));
      expect(within(rows[0]).getByRole('link', { name: 'Harbor Hawks' })).toHaveAttribute(
        'href',
        '/teams/Harbor Hawks'
      );
      // No team counts, and not a word about games that nobody could have played.
      expect(screen.queryByTestId('divisions-without-games')).not.toBeInTheDocument();
      expect(screen.queryByText(/No games yet/)).not.toBeInTheDocument();
    });

    it("links to that season's final standings in History", () => {
      renderBlock();

      const link = screen.getByRole('link', { name: 'Fall 2026 final standings' });
      expect(link).toHaveAttribute('href', '/history#season-fall');
      expect(link).toHaveClass('min-h-11');
    });

    it('has Insights beside the final standings, on a phone only', () => {
      renderBlock();

      const insights = screen.getByRole('link', { name: 'Insights' });
      expect(insights).toHaveAttribute('href', '/insights');
      expect(insights).toHaveClass('min-h-11', 'md:hidden');
      // The same row, after the final standings.
      expect(insights.previousElementSibling).toBe(
        screen.getByRole('link', { name: 'Fall 2026 final standings' })
      );
    });

    it('leaves the start line out when the day is not known', () => {
      mocks.phase.mockReturnValue({ phase: 'between', nextStart: null, isLoading: false });
      renderBlock();

      expect(screen.queryByText(/next season starts/)).not.toBeInTheDocument();
      expect(screen.getByText('Fall 2026 champions')).toBeInTheDocument();
    });

    it.each([
      ['the seasons did not load', () => mocks.seasons.mockReturnValue(loaded())],
      ['the champions did not load', () => mocks.data.mockReturnValue(loaded())],
      ['the season had no champion', () => mocks.data.mockReturnValue(loaded([]))],
    ])('still gives a plain link to History when %s', (_case, fail) => {
      fail();
      renderBlock();

      expect(screen.getByText('Between seasons')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: "Last season's champions" })).toHaveAttribute(
        'href',
        '/history'
      );
      expect(screen.getByRole('link', { name: 'Insights' })).toHaveAttribute('href', '/insights');
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('holds three rows and the link line, unread aloud, while the champions load', () => {
      mocks.data.mockReturnValue({ data: undefined, isLoading: true });
      renderBlock();

      const space = screen.getByTestId('champions-space');
      expect(space).toHaveAttribute('aria-hidden', 'true');
      // The same row heights as the champions: 48px, and 64px from 1024px up.
      expect(space.querySelectorAll('.min-h-12.lg\\:min-h-16')).toHaveLength(3);
      expect(space.lastElementChild).toHaveClass('min-h-11', 'mt-2', 'lg:mt-1');
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });
  });

  it('says the playoffs are on, never the off-season', () => {
    mocks.phase.mockReturnValue({ phase: 'playoffs', nextStart: '2027-01-07', isLoading: false });
    const { container } = renderBlock();

    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Playoffs are on');
    expect(screen.getByRole('link', { name: 'Go to Playoffs' })).toHaveAttribute(
      'href',
      '/playoffs'
    );
    expect(container).not.toHaveTextContent(/off-season|between seasons|next season/i);
    expect(mocks.data).not.toHaveBeenCalled();
  });

  it.each(['season', 'unknown'])('lists the divisions with no games in phase %s', (phase) => {
    mocks.phase.mockReturnValue({ phase, nextStart: null, isLoading: false });
    renderBlock();

    expect(screen.getByText('No games yet')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '·Competitive 2 teams',
      '·Recreational 1 teams',
    ]);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(mocks.data).not.toHaveBeenCalled();
  });
});
