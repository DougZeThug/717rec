import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('framer-motion', () => ({
  m: {
    div: React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
      ({ children, className }, ref) => (
        <div ref={ref} className={className}>
          {children}
        </div>
      )
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
}));

let mockAllBadges: Array<{ team_id: string; id: string }> | undefined;
vi.mock('@/hooks/useTeamBadges', () => ({
  useAllTeamBadges: () => ({ data: mockAllBadges }),
}));

vi.mock('@/utils/logger', () => ({ debugLog: vi.fn() }));

vi.mock('../ViewToggle', () => ({
  default: ({ view }: { view: string }) => <div data-testid="view-toggle" data-view={view} />,
}));

vi.mock('../RankingCard', () => ({
  default: ({
    ranking,
    index,
    compactView,
    sortField,
    showDivision,
    prefetchedBadges,
  }: {
    ranking: { teamId: string; teamName: string };
    index: number;
    compactView?: boolean;
    sortField?: string;
    showDivision?: boolean;
    prefetchedBadges?: unknown[];
  }) => (
    <div
      data-testid={`card-${ranking.teamId}`}
      data-index={index}
      data-compact={String(compactView)}
      data-sort={sortField}
      data-show-division={String(showDivision)}
      data-badge-count={prefetchedBadges?.length ?? 0}
    >
      {ranking.teamName}
    </div>
  ),
}));

import { Ranking } from '@/types';
import { debugLog } from '@/utils/logger';

import RankingsMobileView from '../RankingsMobileView';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const makeRanking = (teamId: string, divisionName: string, powerScore: number): Ranking => ({
  teamId,
  teamName: `Team ${teamId}`,
  wins: 1,
  losses: 1,
  winPercentage: 0.5,
  gamesWon: 2,
  gamesLost: 2,
  gameWinPercentage: 0.5,
  sos: 0.5,
  powerScore,
  divisionName,
  headToHead: {},
  closeMatchLosses: 0,
});

const rankings = [
  makeRanking('a', 'Competitive', 90),
  makeRanking('b', 'Competitive', 80),
  makeRanking('c', 'Recreational', 70),
];

const defaultProps = {
  rankings,
  expandedTeam: null,
  toggleExpand: vi.fn(),
  sortOptions: { field: 'powerScore' as const, direction: 'desc' as const },
  onSortChange: vi.fn(),
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('RankingsMobileView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockAllBadges = undefined;
  });

  it('renders a card for every team', () => {
    render(<RankingsMobileView {...defaultProps} />);
    expect(screen.getByTestId('card-a')).toBeInTheDocument();
    expect(screen.getByTestId('card-b')).toBeInTheDocument();
    expect(screen.getByTestId('card-c')).toBeInTheDocument();
  });

  it('shows division headers with team counts', () => {
    render(<RankingsMobileView {...defaultProps} />);
    // h3: they sit under the "Current Standings" h2.
    expect(screen.getByRole('heading', { level: 3, name: /Competitive/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /Recreational/ })).toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
    expect(screen.getByText('(1)')).toBeInTheDocument();
  });

  it('hides division headers in unified view', () => {
    render(<RankingsMobileView {...defaultProps} showUnified />);
    expect(screen.queryByText('Competitive')).not.toBeInTheDocument();
    expect(screen.getByTestId('card-a')).toHaveAttribute('data-show-division', 'true');
  });

  it('passes the global (not per-division) index to each card', () => {
    render(<RankingsMobileView {...defaultProps} />);
    expect(screen.getByTestId('card-c')).toHaveAttribute('data-index', '2');
  });

  it('defaults to compact cards', () => {
    render(<RankingsMobileView {...defaultProps} />);
    expect(screen.getByTestId('card-a')).toHaveAttribute('data-compact', 'true');
  });

  it('switches to detailed cards when Detailed is selected, and remembers it', async () => {
    render(<RankingsMobileView {...defaultProps} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Detailed' }));

    expect(screen.getByTestId('card-a')).toHaveAttribute('data-compact', 'false');
    expect(localStorage.getItem('rankingsDetailedView')).toBe('true');
  });

  it('keeps the choice when the chosen one is tapped again', async () => {
    render(<RankingsMobileView {...defaultProps} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Compact' }));

    expect(screen.getByTestId('card-a')).toHaveAttribute('data-compact', 'true');
    expect(localStorage.getItem('rankingsDetailedView')).toBeNull();
  });

  // jsdom does no layout, so this pins the class. At 320px the view toggle and the
  // Compact/Detailed toggle did not fit on one row and "Detailed" was cut off.
  it('lets the Compact/Detailed toggle wrap under the view toggle on a narrow phone', () => {
    render(<RankingsMobileView {...defaultProps} view="all" onViewChange={vi.fn()} />);

    const row = screen.getByTestId('view-toggle').parentElement;
    expect(row).toContainElement(screen.getByRole('radio', { name: 'Detailed' }));
    expect(row).toHaveClass('flex', 'flex-wrap', 'justify-between');
  });

  it('restores the detailed view preference from localStorage', () => {
    localStorage.setItem('rankingsDetailedView', 'true');
    render(<RankingsMobileView {...defaultProps} />);
    expect(screen.getByTestId('card-a')).toHaveAttribute('data-compact', 'false');
  });

  // Both views: the line that says what orders the rows, right above them.
  it.each(['false', 'true'])('says what the rows are ranked by (detailed: %s)', (detailed) => {
    localStorage.setItem('rankingsDetailedView', detailed);
    render(<RankingsMobileView {...defaultProps} />);

    expect(screen.getByRole('combobox', { name: 'Ranked by' })).toHaveDisplayValue('Power Score');
    expect(screen.getByRole('button', { name: /^Sorted highest first/ })).toBeInTheDocument();
  });

  it('changes the sort from the "Ranked by" picker and turns it round with the arrow', async () => {
    render(<RankingsMobileView {...defaultProps} />);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Ranked by' }), 'Win %');
    expect(defaultProps.onSortChange).toHaveBeenLastCalledWith('winPercentage');

    await userEvent.click(screen.getByRole('button', { name: /^Sorted highest first/ }));
    expect(defaultProps.onSortChange).toHaveBeenLastCalledWith('powerScore');
  });

  it('names a sort that only the desktop table offers', () => {
    render(
      <RankingsMobileView {...defaultProps} sortOptions={{ field: 'teamName', direction: 'asc' }} />
    );
    expect(screen.getByRole('combobox', { name: 'Ranked by' })).toHaveDisplayValue('Team name');
    expect(screen.getByRole('button', { name: /^Sorted A to Z/ })).toBeInTheDocument();
  });

  it('tells each card which column the list is ranked by', () => {
    render(
      <RankingsMobileView {...defaultProps} sortOptions={{ field: 'sos', direction: 'desc' }} />
    );
    expect(screen.getByTestId('card-a')).toHaveAttribute('data-sort', 'sos');
  });

  it('renders the ViewToggle only when onViewChange is provided', () => {
    const { rerender } = render(<RankingsMobileView {...defaultProps} />);
    expect(screen.queryByTestId('view-toggle')).not.toBeInTheDocument();

    rerender(<RankingsMobileView {...defaultProps} view="all" onViewChange={vi.fn()} />);
    expect(screen.getByTestId('view-toggle')).toHaveAttribute('data-view', 'all');
  });

  it('distributes prefetched badges to the matching team cards', () => {
    mockAllBadges = [
      { team_id: 'a', id: 'badge-1' },
      { team_id: 'a', id: 'badge-2' },
      { team_id: 'c', id: 'badge-3' },
    ];
    render(<RankingsMobileView {...defaultProps} />);

    expect(screen.getByTestId('card-a')).toHaveAttribute('data-badge-count', '2');
    expect(screen.getByTestId('card-b')).toHaveAttribute('data-badge-count', '0');
    expect(screen.getByTestId('card-c')).toHaveAttribute('data-badge-count', '1');
  });

  // Preseason: teams that are 0-0 with no Power Score.
  describe('before the first game', () => {
    const fresh = (teamId: string, divisionName: string): Ranking => ({
      ...makeRanking(teamId, divisionName, 0),
      wins: 0,
      losses: 0,
      gamesWon: 0,
      gamesLost: 0,
      winPercentage: 0,
      gameWinPercentage: 0,
      powerScore: null,
    });

    it('lists the divisions on one "No games yet" line', () => {
      const preseason = [
        fresh('a', 'Competitive'),
        fresh('b', 'Competitive'),
        fresh('c', 'Recreational'),
      ];
      render(<RankingsMobileView {...defaultProps} rankings={preseason} />);

      expect(screen.getByText('Competitive')).toBeInTheDocument();
      expect(screen.getByText('Recreational')).toBeInTheDocument();
      // One ruled block for both divisions, not an empty box per division.
      expect(screen.getAllByText('No games yet')).toHaveLength(1);
      expect(screen.getByTestId('divisions-without-games')).toHaveTextContent(
        'Competitive 2 teams·Recreational 1 teams'
      );
      expect(screen.queryByRole('heading')).not.toBeInTheDocument();
      expect(screen.queryByTestId('card-a')).not.toBeInTheDocument();
    });

    // Nothing to switch between: the view, card and sort controls are hidden.
    it('hides the view toggle, Compact/Detailed and the sort', () => {
      localStorage.setItem('rankingsDetailedView', 'true');
      const preseason = [fresh('a', 'Competitive'), fresh('c', 'Recreational')];
      render(<RankingsMobileView {...defaultProps} rankings={preseason} onViewChange={vi.fn()} />);

      expect(screen.queryByTestId('view-toggle')).not.toBeInTheDocument();
      expect(screen.queryByText('Compact')).not.toBeInTheDocument();
      expect(screen.queryByText('Detailed')).not.toBeInTheDocument();
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      expect(screen.getAllByText('No games yet')).toHaveLength(1);
    });

    it('says it once in the all-teams view', () => {
      const preseason = [fresh('a', 'Competitive'), fresh('c', 'Recreational')];
      render(<RankingsMobileView {...defaultProps} rankings={preseason} showUnified />);

      expect(screen.getAllByText('No games yet')).toHaveLength(1);
    });

    it('shows a division that has played and collapses one that has not into a line', () => {
      const mixed = [
        makeRanking('a', 'Competitive', 90),
        fresh('b', 'Competitive'),
        fresh('c', 'Recreational'),
      ];
      render(<RankingsMobileView {...defaultProps} rankings={mixed} />);

      // Every Competitive card shows, zeros included.
      expect(screen.getByTestId('card-a')).toBeInTheDocument();
      expect(screen.getByTestId('card-b')).toBeInTheDocument();
      expect(screen.queryByTestId('card-c')).not.toBeInTheDocument();
      expect(screen.getAllByText('No games yet')).toHaveLength(1);
      // The waiting division is a line in the block, not a heading of its own.
      expect(screen.getByRole('heading', { name: /Competitive/ })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /Recreational/ })).not.toBeInTheDocument();
      expect(screen.getByTestId('divisions-without-games')).toHaveTextContent('Recreational 1');
      // One division has played, so the controls stay.
      expect(screen.getByText('Compact')).toBeInTheDocument();
    });
  });

  describe('what the arrows count', () => {
    const LINE = 'Arrows: Overall Power change';
    const moved = [{ ...makeRanking('a', 'Competitive', 90), rankChange: 2 }];

    it('says so when the rank is a division rank, or by another column', () => {
      const { rerender } = render(<RankingsMobileView {...defaultProps} rankings={moved} />);
      expect(screen.getByText(LINE)).toBeInTheDocument();

      rerender(
        <RankingsMobileView
          {...defaultProps}
          rankings={moved}
          showUnified
          sortOptions={{ field: 'sos', direction: 'desc' }}
        />
      );
      expect(screen.getByText(LINE)).toBeInTheDocument();
    });

    it('takes no line for all teams by Power, or when no team has an earlier rank', () => {
      const { rerender } = render(
        <RankingsMobileView {...defaultProps} rankings={moved} showUnified />
      );
      expect(screen.queryByText(LINE)).not.toBeInTheDocument();

      rerender(<RankingsMobileView {...defaultProps} />);
      expect(screen.queryByText(LINE)).not.toBeInTheDocument();
    });
  });

  // Nothing on screen changes here: the view writes a debug note about the teams
  // that moved, so a rank bug can be traced from the console on a phone.
  describe('debug note about teams that moved', () => {
    const NOTE = 'Teams with non-zero rank changes:';
    const noteCalls = () => vi.mocked(debugLog).mock.calls.filter(([label]) => label === NOTE);

    it('names each team whose rank went up or down, and skips the rest', () => {
      const moved = [
        { ...makeRanking('a', 'Competitive', 90), rankChange: 2 },
        { ...makeRanking('b', 'Competitive', 80), rankChange: -1 },
        { ...makeRanking('c', 'Recreational', 70), rankChange: 0 },
        { ...makeRanking('d', 'Recreational', 60), rankChange: undefined },
      ];
      render(<RankingsMobileView {...defaultProps} rankings={moved} />);

      expect(noteCalls()).toEqual([
        [
          NOTE,
          [
            { team: 'Team a', rankChange: 2 },
            { team: 'Team b', rankChange: -1 },
          ],
        ],
      ]);
    });

    it('writes no note when no team moved', () => {
      const still = [
        { ...makeRanking('a', 'Competitive', 90), rankChange: 0 },
        { ...makeRanking('b', 'Competitive', 80) },
      ];
      render(<RankingsMobileView {...defaultProps} rankings={still} />);

      expect(noteCalls()).toHaveLength(0);
    });

    it('writes a fresh note when new rankings arrive', () => {
      const { rerender } = render(<RankingsMobileView {...defaultProps} />);
      expect(noteCalls()).toHaveLength(0);

      rerender(
        <RankingsMobileView
          {...defaultProps}
          rankings={[{ ...makeRanking('c', 'Recreational', 70), rankChange: 3 }]}
        />
      );

      expect(noteCalls()).toEqual([[NOTE, [{ team: 'Team c', rankChange: 3 }]]]);
    });
  });
});
