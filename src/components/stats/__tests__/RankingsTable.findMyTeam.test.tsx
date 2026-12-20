import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Ranking } from '@/types';

/*
 * Standings "find my team" (Phase 4.4): a signed-in member's row is marked
 * "Your team" in words and one "Find my team" control scrolls to it and moves
 * focus there. The official order must be the same signed in and signed out, in
 * the desktop table and in the phone's Compact and Detailed cards.
 */

let mockIsMobile = false;
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => mockIsMobile }));
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));
vi.mock('@/hooks/useTeamBadges', () => ({
  useTeamBadges: () => ({ data: [], isLoading: false, error: null }),
  useAllTeamBadges: () => ({ data: [] }),
}));
vi.mock('../LeagueLeaderboardCarousel', () => ({ default: () => null }));

import RankingsTable from '../RankingsTable';

const ranking = (
  teamId: string,
  teamName: string,
  divisionName: string,
  powerScore: number,
  wins: number
): Ranking => ({
  teamId,
  teamName,
  divisionName,
  powerScore,
  wins,
  losses: 8 - wins,
  winPercentage: wins / 8,
  gamesWon: wins * 2,
  gamesLost: (8 - wins) * 2,
  gameWinPercentage: wins / 8,
  sos: 0.6,
  headToHead: {},
  closeMatchLosses: 0,
});

// Already in the official order (useTeamRankings), two divisions.
const RANKINGS: Ranking[] = [
  ranking('t-rail', 'Rail Riders', 'Competitive', 81.2, 7),
  ranking('t-pin', 'Pin Pals', 'Competitive', 74.5, 6),
  ranking('t-sack', 'Sack Attack', 'Intermediate', 70.1, 6),
  ranking('t-corn', 'Corn Stars', 'Intermediate', 52.4, 3),
];
const MY_TEAM = 't-sack';

const renderTable = (myTeamId: string | null, view: 'division' | 'all' = 'division') =>
  render(
    <MemoryRouter initialEntries={['/stats']}>
      <RankingsTable
        rankings={RANKINGS}
        showUnified={view === 'all'}
        myTeamId={myTeamId}
        view={view}
        onViewChange={vi.fn()}
      />
    </MemoryRouter>
  );

/** The team links in the order they are drawn. */
const teamOrder = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.getAttribute('href')?.startsWith('/teams/'))
    .map((link) => link.getAttribute('href'));

const MODES: [string, boolean, boolean][] = [
  ['the desktop table', false, false],
  ['Compact phone cards', true, false],
  ['Detailed phone cards', true, true],
];

describe('Standings: find my team', () => {
  beforeAll(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    mockIsMobile = false;
  });

  describe.each(MODES)('in %s', (_mode, isMobile, detailed) => {
    beforeEach(() => {
      mockIsMobile = isMobile;
      localStorage.setItem('rankingsDetailedView', String(detailed));
    });

    it.each(['division', 'all'] as const)(
      'keeps the official order signed in and signed out (%s view)',
      (view) => {
        const visitor = renderTable(null, view);
        const visitorOrder = teamOrder();
        visitor.unmount();

        renderTable(MY_TEAM, view);
        expect(teamOrder()).toEqual(visitorOrder);
        expect(visitorOrder.length).toBeGreaterThanOrEqual(RANKINGS.length);
      }
    );

    it('marks only the member row "Your team", in words', () => {
      renderTable(MY_TEAM);

      const tags = screen.getAllByText('Your team');
      expect(tags).toHaveLength(1);
      const myLink = tags[0].closest('a');
      expect(myLink).toHaveAttribute('href', '/teams/sack-attack');
      expect(myLink).toHaveAccessibleName(/Sack Attack/);
      // The orange edge: on a phone card it needs the paper class, because the
      // paper style's border: 0 outweighs Tailwind's border-l-* there.
      if (isMobile) {
        expect(myLink?.closest('.paper-panel')).toHaveClass('paper-edge-mine');
        expect(document.querySelectorAll('.paper-edge-mine')).toHaveLength(1);
      }
    });

    it('scrolls to the member row and moves focus to it', async () => {
      const scrollIntoView = vi.mocked(HTMLElement.prototype.scrollIntoView);
      scrollIntoView.mockClear();
      renderTable(MY_TEAM);
      const before = teamOrder();

      await userEvent.click(screen.getByRole('button', { name: 'Find my team' }));

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toHaveAttribute('href', '/teams/sack-attack');
      expect(within(document.activeElement as HTMLElement).getByText('Your team')).toBeVisible();
      expect(teamOrder()).toEqual(before);
    });

    it('shows no cue and no control to a visitor', () => {
      renderTable(null);

      expect(screen.queryByText('Your team')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Find my team' })).not.toBeInTheDocument();
    });

    it('shows no control when the member team is not in the list', () => {
      renderTable('t-somebody-else');

      expect(screen.queryByText('Your team')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Find my team' })).not.toBeInTheDocument();
    });
  });
});
