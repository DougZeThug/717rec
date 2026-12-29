import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ phase: vi.fn(), seasons: vi.fn(), data: vi.fn() }));
vi.mock('@/hooks/scheduling/useSeasonPhase', () => ({ useSeasonPhase: () => mocks.phase() }));
vi.mock('@/hooks/useSeasons', () => ({ useHistoricalSeasons: () => mocks.seasons() }));
vi.mock('@/components/history/useSeasonData', () => ({
  useSeasonData: (id: string, enabled: boolean) => mocks.data(id, enabled),
}));

import OffseasonSection from '../OffseasonSection';

const season = (id: string, name: string, start_date: string, is_active = false) => ({
  id,
  name,
  start_date,
  is_active,
  playoffs_active: false,
});
// Newest first, as the read returns them. The one that has not started is not "last season".
const SEASONS = [
  season('next', 'Winter 2099', '2099-01-07'),
  season('fall', 'Fall 2026', '2026-09-03'),
  season('summer', 'Summer 2026', '2026-06-04'),
];

const row = (team_name: string, division_name: string | null, champion = true) => ({
  team_id: team_name,
  team_name,
  division_name,
  champion,
  team_logo_url: null,
  team_image_url: null,
});

const FALL = [
  row('Mill Foxes', 'Recreational'),
  row('Harbor Hawks', 'Competitive'),
  row('Quarry Owls', 'Intermediate'),
  row('Ridge Crew', 'Competitive', false),
];

const loaded = (data?: unknown) => ({ data, isLoading: false });
/** What each season's read answers; a season not named here is still disabled. */
const seasonRows = (answers: Record<string, unknown>) =>
  mocks.data.mockImplementation((id: string) => answers[id] ?? loaded());

const renderSection = () =>
  render(
    <MemoryRouter>
      <OffseasonSection />
    </MemoryRouter>
  );

describe('OffseasonSection', () => {
  beforeEach(() => {
    mocks.phase.mockReturnValue({ phase: 'between' });
    mocks.seasons.mockReturnValue(loaded(SEASONS));
    seasonRows({
      fall: loaded(FALL),
      summer: loaded([row('Harbor Hawks', 'Competitive')]),
    });
  });

  it.each(['season', 'playoffs', 'unknown'])('draws and reads nothing in phase %s', (phase) => {
    mocks.phase.mockReturnValue({ phase });
    const { container } = renderSection();
    expect(container).toBeEmptyDOMElement();
    expect(mocks.data).not.toHaveBeenCalled();
  });

  it('leaves out a title that the results deny, and says that it is under review', () => {
    const [foxes, hawks, ...others] = FALL;
    const denied = { ...hawks, denied_place_record: { wins: 4, losses: 2 } };
    seasonRows({
      fall: loaded([foxes, denied, ...others]),
      summer: loaded([row('Harbor Hawks', 'Competitive')]),
    });
    renderSection();
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Fall 2026 champions');
    expect(screen.queryByText('Harbor Hawks')).not.toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('Competitive result under review')).toBeInTheDocument();
  });

  it("shows last season's champions, the top division first, with no record", () => {
    renderSection();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Between seasons');
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent(
      'Harbor Hawks did it again.'
    );
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('CompetitiveHarbor Hawks'),
      expect.stringContaining('IntermediateQuarry Owls'),
      expect.stringContaining('RecreationalMill Foxes'),
    ]);
  });

  it('links each champion to its team page, but not a team whose row is gone', () => {
    seasonRows({
      fall: loaded([...FALL.slice(0, 2), row('Unknown Team', 'Intermediate')]),
      summer: loaded([]),
    });
    renderSection();
    expect(screen.getByRole('link', { name: 'Harbor Hawks' })).toHaveAttribute(
      'href',
      '/teams/Harbor Hawks'
    );
    expect(screen.getByRole('link', { name: 'Mill Foxes' })).toBeInTheDocument();
    expect(screen.getByText('Unknown Team')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Unknown Team' })).not.toBeInTheDocument();
  });

  it('names the season, and leads to the offseason edition with one link', () => {
    renderSection();
    expect(screen.getByText('Fall 2026 champions')).toBeInTheDocument();
    const editionLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href') === '/insights');
    expect(editionLinks).toHaveLength(1);
    expect(editionLinks[0]).toHaveTextContent('Rivalries, records and the title race');
    // The spoken name starts with the visible words, so a voice command finds it.
    expect(editionLinks[0]).toHaveAccessibleName(/^Rivalries, records and the title race/u);
  });

  it('does not say "again" for a new champion, and works with one finished season', () => {
    seasonRows({
      fall: loaded(FALL),
      summer: loaded([row('Quarry Owls', 'Competitive')]),
    });
    const { unmount } = renderSection();
    expect(screen.getByText('Harbor Hawks took the top title.')).toBeInTheDocument();
    unmount();

    mocks.seasons.mockReturnValue(loaded(SEASONS.slice(0, 2)));
    renderSection();
    expect(screen.getByText('Harbor Hawks took the top title.')).toBeInTheDocument();
  });

  it('holds its height, unread by a screen reader, while it loads', () => {
    seasonRows({ fall: { data: undefined, isLoading: true } });
    const { container } = renderSection();
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstElementChild).toHaveClass('min-h-[380px]');
  });

  it.each([
    ['last season failed', { summer: loaded([]) }],
    ['the season before failed', { fall: loaded(FALL) }],
    ['last season had no champion', { fall: loaded([row('A', null, false)]), summer: loaded([]) }],
  ])('draws nothing when %s', (_name, answers) => {
    seasonRows(answers);
    expect(renderSection().container).toBeEmptyDOMElement();
  });

  it('draws nothing when the seasons did not load', () => {
    mocks.seasons.mockReturnValue(loaded());
    expect(renderSection().container).toBeEmptyDOMElement();
  });
});
