import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

let mockAllBadges: Array<{ team_id: string; id: string }> | undefined;
vi.mock('@/hooks/useTeamBadges', () => ({
  useAllTeamBadges: () => ({ data: mockAllBadges }),
}));

vi.mock('@/utils/logger', () => ({ debugLog: vi.fn() }));

vi.mock('../../RankingTableRow', () => ({
  default: ({
    ranking,
    index,
    showDivision,
    isExpanded,
    onToggleExpand,
    showRankChange,
    prefetchedBadges,
  }: {
    ranking: { teamId: string; teamName: string };
    index: number;
    showDivision?: boolean;
    isExpanded?: boolean;
    onToggleExpand?: () => void;
    showRankChange?: boolean;
    prefetchedBadges?: unknown[];
  }) => (
    <tr
      data-testid={`row-${ranking.teamId}`}
      data-index={index}
      data-show-division={String(showDivision)}
      data-expanded={String(isExpanded)}
      data-rank-change={String(showRankChange)}
      data-badge-count={prefetchedBadges?.length ?? 0}
    >
      <td>
        <button data-testid={`toggle-${ranking.teamId}`} onClick={onToggleExpand}>
          {ranking.teamName}
        </button>
      </td>
    </tr>
  ),
}));

import { Ranking } from '@/types';

import DivisionRankingsSection from '../DivisionRankingsSection';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const makeRanking = (teamId: string): Ranking => ({
  teamId,
  teamName: `Team ${teamId}`,
  wins: 1,
  losses: 1,
  winPercentage: 0.5,
  gamesWon: 2,
  gamesLost: 2,
  gameWinPercentage: 0.5,
  sos: 0.5,
  powerScore: 50,
  divisionName: 'Competitive',
  headToHead: {},
  closeMatchLosses: 0,
});

const divisionTeams = [makeRanking('b'), makeRanking('c')];
const allRankings = [makeRanking('a'), makeRanking('b'), makeRanking('c')];

const defaultProps = {
  divisionName: 'Competitive',
  rankings: divisionTeams,
  allRankings,
  expandedTeam: null,
  toggleExpand: vi.fn(),
  sortOptions: { field: 'powerScore' as const, direction: 'desc' as const },
  onSortChange: vi.fn(),
  isLight: true,
};

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('DivisionRankingsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAllBadges = undefined;
  });

  // h3: it sits under the "Current Standings" h2, as on a phone.
  it('renders the division heading', () => {
    render(<DivisionRankingsSection {...defaultProps} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Competitive' })).toBeInTheDocument();
  });

  it('renders a row for each team with the global index from allRankings', () => {
    render(<DivisionRankingsSection {...defaultProps} />);
    // 'b' is at global index 1, 'c' at 2, even though they are rows 0/1 here
    expect(screen.getByTestId('row-b')).toHaveAttribute('data-index', '1');
    expect(screen.getByTestId('row-c')).toHaveAttribute('data-index', '2');
  });

  it('renders the standard column headers', () => {
    render(<DivisionRankingsSection {...defaultProps} />);
    const headerTexts = screen
      .getAllByRole('columnheader')
      .map((th) => th.textContent?.trim() ?? '');
    for (const header of [
      'Team',
      'Power',
      'W-L',
      'Win %',
      'SOS',
      'Streak',
      'Overall Power change',
    ]) {
      expect(headerTexts).toContain(header);
    }
  });

  it('shows the Division column only in unified view', () => {
    const { rerender } = render(<DivisionRankingsSection {...defaultProps} />);
    expect(screen.queryByText('Division')).not.toBeInTheDocument();

    rerender(<DivisionRankingsSection {...defaultProps} showUnified />);
    expect(screen.getByText('Division')).toBeInTheDocument();
    expect(screen.getByTestId('row-b')).toHaveAttribute('data-show-division', 'true');
  });

  // The arrow counts places in the overall Power ranking, and only there.
  it.each([
    ['All teams by Power', true, 'powerScore', 'desc', 'true'],
    ['one division', false, 'powerScore', 'desc', 'false'],
    ['All teams by SOS', true, 'sos', 'desc', 'false'],
    ['All teams, lowest Power first', true, 'powerScore', 'asc', 'false'],
  ] as const)(
    'puts the arrow beside the rank or not: %s',
    (_name, all, field, direction, shown) => {
      render(
        <DivisionRankingsSection
          {...defaultProps}
          showUnified={all}
          sortOptions={{ field, direction }}
        />
      );
      expect(screen.getByTestId('row-b')).toHaveAttribute('data-rank-change', shown);
    }
  );

  it('marks the active sort column with aria-sort', () => {
    render(
      <DivisionRankingsSection
        {...defaultProps}
        sortOptions={{ field: 'wins', direction: 'asc' }}
      />
    );
    const winsHeader = screen.getByText(/^W-L/).closest('th');
    expect(winsHeader).toHaveAttribute('aria-sort', 'ascending');
    const powerHeader = screen.getByText(/^Power/).closest('th');
    expect(powerHeader).toHaveAttribute('aria-sort', 'none');
  });

  it('calls onSortChange with the field when a header is clicked', async () => {
    render(<DivisionRankingsSection {...defaultProps} />);
    await userEvent.click(screen.getByText(/^Win %/));
    expect(defaultProps.onSortChange).toHaveBeenCalledWith('winPercentage');
  });

  // B-34: the headings were bare <th> elements with a click handler, so the
  // table could not be sorted from a keyboard at all.
  describe('keyboard operation (B-34)', () => {
    it('exposes every sortable heading as a button', () => {
      render(<DivisionRankingsSection {...defaultProps} />);
      for (const name of ['Team', 'Power', 'W-L', 'Win %', 'Games', 'Game %', 'SOS', 'Streak']) {
        expect(screen.getByRole('button', { name })).toBeInTheDocument();
      }
    });

    it('sorts on Enter and on Space', async () => {
      render(<DivisionRankingsSection {...defaultProps} />);
      const streak = screen.getByRole('button', { name: 'Streak' });

      streak.focus();
      expect(streak).toHaveFocus();

      await userEvent.keyboard('{Enter}');
      expect(defaultProps.onSortChange).toHaveBeenCalledWith('streak');

      defaultProps.onSortChange.mockClear();
      await userEvent.keyboard(' ');
      expect(defaultProps.onSortChange).toHaveBeenCalledWith('streak');
    });

    it('does not offer the # column as a sort control', () => {
      render(<DivisionRankingsSection {...defaultProps} />);
      // Rank is the row's position under the current sort, not a value of its
      // own, so there is nothing to sort by. It used to be wired up and fell
      // through to a power-score sort.
      expect(screen.queryByRole('button', { name: '#' })).not.toBeInTheDocument();
    });

    it('offers the two width-gated columns as sort controls', async () => {
      render(<DivisionRankingsSection {...defaultProps} />);
      await userEvent.click(screen.getByRole('button', { name: 'Games' }));
      expect(defaultProps.onSortChange).toHaveBeenCalledWith('gamesWon');

      await userEvent.click(screen.getByRole('button', { name: 'Game %' }));
      expect(defaultProps.onSortChange).toHaveBeenCalledWith('gameWinPercentage');
    });
  });

  it('flags the expanded team row', () => {
    render(<DivisionRankingsSection {...defaultProps} expandedTeam="c" />);
    expect(screen.getByTestId('row-c')).toHaveAttribute('data-expanded', 'true');
    expect(screen.getByTestId('row-b')).toHaveAttribute('data-expanded', 'false');
  });

  it('toggles a team when its row control is clicked', async () => {
    render(<DivisionRankingsSection {...defaultProps} />);
    await userEvent.click(screen.getByTestId('toggle-b'));
    expect(defaultProps.toggleExpand).toHaveBeenCalledWith('b');
  });

  // Preseason: every team in the division is 0-0 with no Power Score.
  describe('before the first game', () => {
    const fresh = (teamId: string): Ranking => ({
      ...makeRanking(teamId),
      wins: 0,
      losses: 0,
      gamesWon: 0,
      gamesLost: 0,
      winPercentage: 0,
      gameWinPercentage: 0,
      powerScore: null,
    });

    it('keeps the heading and says "No games yet" instead of rows of zeros', () => {
      render(
        <DivisionRankingsSection
          {...defaultProps}
          rankings={[fresh('b'), fresh('c')]}
          allRankings={[fresh('a'), fresh('b'), fresh('c')]}
        />
      );

      expect(screen.getByRole('heading', { name: 'Competitive' })).toBeInTheDocument();
      expect(screen.getByText('No games yet')).toBeInTheDocument();
      expect(screen.queryByTestId('row-b')).not.toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('shows every row, zeros included, once one team in the division has played', () => {
      render(
        <DivisionRankingsSection {...defaultProps} rankings={[makeRanking('b'), fresh('c')]} />
      );

      expect(screen.queryByText('No games yet')).not.toBeInTheDocument();
      expect(screen.getByTestId('row-b')).toBeInTheDocument();
      expect(screen.getByTestId('row-c')).toBeInTheDocument();
    });

    // A tie leaves W-L at 0-0, but the team played and has a Power Score.
    it('shows the rows when the only match so far was a tie', () => {
      const tie = { ...fresh('b'), gamesWon: 1, gamesLost: 1, powerScore: 40 };
      render(<DivisionRankingsSection {...defaultProps} rankings={[tie, fresh('c')]} />);

      expect(screen.queryByText('No games yet')).not.toBeInTheDocument();
      expect(screen.getByTestId('row-b')).toBeInTheDocument();
    });
  });

  it('hands each row its prefetched badges', () => {
    mockAllBadges = [
      { team_id: 'b', id: 'badge-1' },
      { team_id: 'b', id: 'badge-2' },
    ];
    render(<DivisionRankingsSection {...defaultProps} />);
    expect(screen.getByTestId('row-b')).toHaveAttribute('data-badge-count', '2');
    expect(screen.getByTestId('row-c')).toHaveAttribute('data-badge-count', '0');
  });
});
