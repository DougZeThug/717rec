import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import type { MatchWithOpponent, TeamInfo } from '../myMatchesTypes';

// Stub the row so its own data hooks are never pulled into this render.
vi.mock('../MyMatchRow', () => ({
  MatchRow: ({ matchInfo }: { matchInfo: MatchWithOpponent }) => (
    <div data-testid="match-row">{matchInfo.opponent.name}</div>
  ),
}));

const mockUseCanScoreMatch = vi.hoisted(() => vi.fn(() => ({ canScore: true })));

vi.mock('@/hooks/live-scoring/useCanScoreMatch', () => ({
  useCanScoreMatch: mockUseCanScoreMatch,
}));

import MyMatchesSection from '../MyMatchesSection';

const myTeam: TeamInfo = { id: 'team-1', name: 'Three Amigos', logoUrl: null };

const matchInfo: MatchWithOpponent = {
  match: { id: 'match-9', team1Id: 'team-1', team2Id: 'team-2' } as Match,
  opponent: { id: 'team-2', name: 'Baggin Rights', logoUrl: null },
  weekNumber: 4,
};

const renderSection = (
  matches = [matchInfo],
  isPreviousMatches = false,
  overdueMatches: MatchWithOpponent[] = []
) =>
  render(
    <MemoryRouter>
      <MyMatchesSection
        matches={matches}
        myTeam={myTeam}
        isPreviousMatches={isPreviousMatches}
        overdueMatches={overdueMatches}
      />
    </MemoryRouter>
  );

// Last Thursday's match, still unscored. 7 PM on Thu 10 Dec 2026, local.
const owedMatch: MatchWithOpponent = {
  match: {
    id: 'match-owed',
    team1Id: 'team-1',
    team2Id: 'team-3',
    date: new Date(2026, 11, 10, 19, 0, 0).toISOString(),
    iscompleted: false,
  } as Match,
  opponent: { id: 'team-3', name: 'Corn Stars', logoUrl: null },
  weekNumber: 3,
};

describe('MyMatchesSection', () => {
  beforeEach(() => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
  });

  // --primary is a fill colour: as text it read under 4.5:1 in the dark theme.
  it('writes the section title in the primary text colour', () => {
    renderSection();

    const title = screen.getByText('Your Next Match');
    expect(title).toHaveClass('text-primary-text');
    expect(title).not.toHaveClass('text-primary');
  });

  // jsdom does no layout, so this pins the classes. The link was 16px tall and
  // drawn in 70% primary, which was too faint to read as text.
  it('makes "See full schedule" at least 24px tall and readable', () => {
    renderSection();

    const link = screen.getByRole('link', { name: 'See full schedule' });
    expect(link).toHaveAttribute('href', '/schedule');
    expect(link).toHaveClass(
      // A 44px tap area on top of the 24px drawn height.
      'hit-area-44',
      'min-h-6',
      'inline-flex',
      'items-center',
      'text-primary-text',
      'hover:underline'
    );
    expect(link).not.toHaveClass('text-primary/70');
  });

  // The title icon: a calendar for the next matches, a trophy for the last ones.
  it.each([
    [false, 'lucide-calendar'],
    [true, 'lucide-trophy'],
  ])('draws the title icon (previous %s)', (isPreviousMatches, iconClass) => {
    const { container } = renderSection([matchInfo], isPreviousMatches);

    const icon = container.querySelector(`svg.${iconClass}`);
    expect(icon).toHaveClass('text-primary');
    expect(icon).not.toHaveClass('transition-all');
    expect(icon).toHaveAttribute('width', '16');
    expect(icon).toHaveAttribute('stroke-width', '2');
  });

  it('names the section for more than one previous match', () => {
    renderSection([matchInfo, { ...matchInfo, match: { ...matchInfo.match, id: 'm-2' } }], true);

    expect(screen.getByText('Your Last Matches')).toBeInTheDocument();
    expect(screen.getAllByTestId('match-row')).toHaveLength(2);
  });

  it('renders nothing with no matches', () => {
    const { container } = renderSection([]);

    expect(container).toBeEmptyDOMElement();
  });

  // Tonight's card with the 6:30 game final and the 8:30 game still to play is
  // neither "next" nor "last".
  it('names a night with a final match "Your Matches"', () => {
    renderSection([
      { ...matchInfo, match: { ...matchInfo.match, id: 'm-630', iscompleted: true } },
      { ...matchInfo, match: { ...matchInfo.match, id: 'm-830', iscompleted: false } },
    ]);

    expect(screen.getByText('Your Matches')).toBeInTheDocument();
    expect(screen.getAllByTestId('match-row')).toHaveLength(2);
  });

  it('keeps "Your Next Matches" when nothing on the night is final yet', () => {
    renderSection([matchInfo, { ...matchInfo, match: { ...matchInfo.match, id: 'm-2' } }]);

    expect(screen.getByText('Your Next Matches')).toBeInTheDocument();
  });
});

describe('MyMatchesSection Score owed line', () => {
  beforeEach(() => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
  });

  it("links last week's unscored match to live scoring, under the rows", () => {
    renderSection([matchInfo], false, [owedMatch]);

    expect(screen.getByText(/Score owed/)).toHaveTextContent(
      'Score owed · THU 12.10.26Thursday, December 10, 2026 vs Corn Stars'
    );
    const link = screen.getByRole('link', { name: /^Score Three Amigos vs Corn Stars/ });
    expect(link).toHaveTextContent('Score');
    expect(link).toHaveAttribute('href', '/matches/match-owed/live');
    expect(link).toHaveClass('hit-area-44', 'text-primary-text');

    // Below the rows and above "See full schedule".
    const row = screen.getByTestId('match-row');
    const schedule = screen.getByRole('link', { name: 'See full schedule' });
    expect(row.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link.compareDocumentPosition(schedule) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides the line from someone who may not score the match', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: false });
    renderSection([matchInfo], false, [owedMatch]);

    expect(screen.queryByText(/Score owed/)).not.toBeInTheDocument();
    expect(screen.getByTestId('match-row')).toBeInTheDocument();
  });

  it('shows the card for an owed score alone, with no match rows or title', () => {
    renderSection([], false, [owedMatch]);

    expect(screen.getByText(/Score owed/)).toBeInTheDocument();
    expect(screen.queryByTestId('match-row')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Your /)).not.toBeInTheDocument();
  });

  it('shows the owed line under a last-night fallback card too', () => {
    renderSection([{ ...matchInfo, match: { ...matchInfo.match, iscompleted: true } }], true, [
      owedMatch,
    ]);

    expect(screen.getByText('Your Last Match')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /^Score Three Amigos vs Corn Stars/ })
    ).toBeInTheDocument();
  });
});
