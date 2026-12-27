import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockUseRecapEditionBySlug, mockUseTeamsQuery, mockScrollRestoration } = vi.hoisted(() => ({
  mockUseRecapEditionBySlug: vi.fn(),
  mockUseTeamsQuery: vi.fn(),
  mockScrollRestoration: vi.fn(),
}));

vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: (...args: unknown[]) => mockUseTeamsQuery(...args),
}));
vi.mock('@/hooks/useScrollRestoration', () => ({
  default: (key: string) => mockScrollRestoration(key),
}));

vi.mock('@/hooks/useRecapEditions', () => ({
  useRecapEditionBySlug: (...args: unknown[]) => mockUseRecapEditionBySlug(...args),
}));

vi.mock('@/components/seo/SeoHead', () => ({ default: () => null }));
vi.mock('../NotFound', () => ({ default: () => <div>Page Not Found</div> }));

import RecapEdition from '../RecapEdition';

const facts = {
  factsSchemaVersion: 1 as const,
  seasonId: 's-1',
  seasonName: 'Fall 2026',
  seasonSlug: 'fall-2026',
  weekNumber: 6,
  weekStartIso: '2026-10-09T04:00:00.000Z',
  weekEndIso: '2026-10-16T04:00:00.000Z',
  upsets: [],
  hotStreaks: [],
  movers: { basis: 'compared' as const, currentWeek: 6, previousWeek: 5, risers: [], faller: null },
  teamOfTheWeek: null,
  divisions: [
    {
      divisionId: 'd-1',
      divisionName: 'Competitive',
      standings: [
        {
          rank: 1,
          teamId: 't-1',
          teamName: 'Corn Stars',
          logoUrl: null,
          wins: 7,
          losses: 1,
          gameWins: 15,
          gameLosses: 4,
          powerScore: 88.2,
          delta: 1.1,
        },
      ],
    },
  ],
  unresolvedMatchCount: 0,
  generatedAt: '2026-10-16T12:00:00.000Z',
};

const edition = (overrides: Record<string, unknown> = {}) => ({
  id: 'e-1',
  status: 'published',
  first_published_at: '2026-10-16T12:00:00.000Z',
  published_at: '2026-10-16T12:00:00.000Z',
  ...overrides,
});

const version = (overrides: Record<string, unknown> = {}) => ({
  id: 'v-1',
  headline: 'Corn Stars stay top',
  caption: 'Week 6 is in the books.',
  graphic_url: null,
  ...overrides,
});

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/recap/:seasonSlug/:week" element={<RecapEdition />} />
      </Routes>
    </MemoryRouter>
  );

describe('RecapEdition', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTeamsQuery.mockReturnValue({ data: [{ id: 't-1', name: 'Corn Stars' }] });
    mockUseRecapEditionBySlug.mockReturnValue({
      data: { facts, edition: edition(), version: version() },
      isLoading: false,
      isError: false,
    });
  });

  it('renders the edition at its public address', () => {
    renderAt('/recap/fall-2026/week-6');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Corn Stars stay top');
    expect(screen.getByText('Fall 2026 · Week 6')).toBeInTheDocument();
    expect(screen.getByText('Week 6 is in the books.')).toBeInTheDocument();
  });

  it.each([null, '', '   '])(
    'titles the page with the week when the headline is %j',
    (headline) => {
      mockUseRecapEditionBySlug.mockReturnValue({
        data: { facts, edition: edition(), version: version({ headline }) },
        isLoading: false,
        isError: false,
      });
      renderAt('/recap/fall-2026/week-6');

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Week 6');
      expect(screen.getByText('Fall 2026')).toBeInTheDocument();
    }
  );

  describe('power rankings links', () => {
    const ranked = (teamId: string, teamName: string, rank: number) => ({
      rank,
      previousRank: null,
      teamId,
      teamName,
      logoUrl: null,
      division: 'Competitive',
      grade: 'A',
      gpa: 3.8,
      categories: [],
      wins: 6,
      losses: 2,
      powerScore: 72.4,
      delta: null,
    });

    beforeEach(() => {
      mockUseRecapEditionBySlug.mockReturnValue({
        data: {
          facts: {
            ...facts,
            divisions: [],
            powerRankings: [ranked('t-1', 'Old Corn Stars', 1), ranked('t-2', 'Gone Team', 2)],
          },
          edition: edition(),
          version: version(),
        },
        isLoading: false,
        isError: false,
      });
    });

    it('links a team that has a page, by id, under the name it had that week', () => {
      mockUseTeamsQuery.mockReturnValue({ data: [{ id: 't-1', name: 'New Name' }] });
      renderAt('/recap/fall-2026/week-6');

      expect(screen.getByRole('link', { name: 'Old Corn Stars' })).toHaveAttribute(
        'href',
        '/teams/t-1'
      );
      expect(screen.queryByText('New Name')).not.toBeInTheDocument();
    });

    it('prints a team with no page as plain text', () => {
      renderAt('/recap/fall-2026/week-6');

      expect(screen.getByText('Gone Team')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Gone Team' })).not.toBeInTheDocument();
    });

    it('still prints every name when the team list cannot be read', () => {
      mockUseTeamsQuery.mockReturnValue({ data: undefined, isError: true });
      renderAt('/recap/fall-2026/week-6');

      expect(screen.getByText('Old Corn Stars')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Old Corn Stars' })).not.toBeInTheDocument();
    });
  });

  it("keeps the reader's place for this visit, not for the address alone", () => {
    renderAt('/recap/fall-2026/week-6');

    expect(mockScrollRestoration).toHaveBeenCalledWith(
      expect.stringMatching(/^\/recap\/fall-2026\/week-6:.+/u)
    );
  });

  // The route has to take a whole segment, so the page owns the `week-N` shape.
  it('rejects a malformed week segment', () => {
    renderAt('/recap/fall-2026/banana');

    expect(screen.getByText('Page Not Found')).toBeInTheDocument();
  });

  it('rejects a week number outside a real season', () => {
    renderAt('/recap/fall-2026/week-99');

    expect(screen.getByText('Page Not Found')).toBeInTheDocument();
  });

  it('passes the parsed week number to the query, not the raw segment', () => {
    renderAt('/recap/fall-2026/week-6');

    expect(mockUseRecapEditionBySlug).toHaveBeenCalledWith('fall-2026', 6);
  });

  it('renders standings from the frozen facts', () => {
    renderAt('/recap/fall-2026/week-6');

    expect(screen.getByText('Competitive')).toBeInTheDocument();
    expect(screen.getByText('Corn Stars')).toBeInTheDocument();
    expect(screen.getByText('7–1')).toBeInTheDocument();
    expect(screen.getByText('88.2')).toBeInTheDocument();
  });

  // Phone polish wave 6: the same rules in the division tables, and a Home
  // link tall enough to tap (24px).
  it('keeps the division W–L record on one line and the team column readable', () => {
    renderAt('/recap/fall-2026/week-6');

    expect(screen.getByRole('columnheader', { name: 'W–L' })).toHaveClass('whitespace-nowrap');
    expect(screen.getByRole('cell', { name: '7–1' })).toHaveClass('whitespace-nowrap');
    expect(screen.getByRole('cell', { name: 'Corn Stars' })).toHaveClass(
      'min-w-28',
      '[overflow-wrap:anywhere]'
    );
  });

  it('puts each division table in a sideways scroll box a keyboard can reach', () => {
    renderAt('/recap/fall-2026/week-6');

    const region = screen.getByRole('region', { name: 'Competitive standings table' });
    expect(region).toHaveClass('overflow-x-auto', 'focus-visible:ring-2');
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toContainElement(screen.getByRole('table'));
  });

  it('gives the Home link a 24px tap height', () => {
    renderAt('/recap/fall-2026/week-6');

    expect(screen.getByRole('link', { name: 'Home' })).toHaveClass(
      'inline-flex',
      'min-h-6',
      'items-center'
    );
  });

  it('shows only the original date when nothing was corrected', () => {
    renderAt('/recap/fall-2026/week-6');

    expect(screen.getByText(/Published FRI 10.16.26/)).toBeInTheDocument();
    expect(screen.queryByText(/Corrected/)).not.toBeInTheDocument();
  });

  it('shows both dates once a correction has been published', () => {
    mockUseRecapEditionBySlug.mockReturnValue({
      data: {
        facts,
        edition: edition({ published_at: '2026-10-20T12:00:00.000Z' }),
        version: version(),
      },
      isLoading: false,
      isError: false,
    });

    renderAt('/recap/fall-2026/week-6');

    expect(screen.getByText(/Published FRI 10.16.26/)).toBeInTheDocument();
    expect(screen.getByText(/Corrected TUE 10.20.26/)).toBeInTheDocument();
  });

  it('shows Not Found when nothing is published at that address', () => {
    mockUseRecapEditionBySlug.mockReturnValue({
      data: null,
      isLoading: false,
      isError: false,
    });

    renderAt('/recap/fall-2026/week-6');

    expect(screen.getByText('Page Not Found')).toBeInTheDocument();
  });
});
