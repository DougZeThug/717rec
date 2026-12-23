import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

vi.mock('framer-motion', () => ({
  m: {
    div: React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
      ({ children, className, onClick }, ref) => (
        <div ref={ref} className={className} onClick={onClick}>
          {children}
        </div>
      )
    ),
  },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/utils/logger', () => ({ debugLog: vi.fn() }));

vi.mock('@/components/badges/TeamBadgeCollection', () => ({
  default: ({ teamId }: { teamId: string }) => <div data-testid={`badges-${teamId}`} />,
}));

vi.mock('@/components/ui/entity-card', () => ({
  EntityCard: ({
    children,
    className,
    onClick,
  }: {
    children: React.ReactNode;
    className?: string;
    onClick?: () => void;
  }) => (
    <div data-testid="entity-card" className={className} onClick={onClick}>
      {children}
    </div>
  ),
}));

vi.mock('@/components/ui/power-score-gauge', () => ({
  PowerScoreGauge: ({ score }: { score: number }) => (
    <div data-testid="power-gauge" data-score={score} />
  ),
}));

import { Ranking } from '@/types';

import RankingCard from '../RankingCard';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const makeRanking = (overrides: Partial<Ranking> = {}): Ranking => ({
  teamId: 'team-1',
  teamName: 'Team One',
  wins: 6,
  losses: 2,
  winPercentage: 0.75,
  gamesWon: 14,
  gamesLost: 6,
  gameWinPercentage: 0.7,
  sos: 0.62,
  powerScore: 71.3,
  divisionName: 'Competitive',
  headToHead: {},
  closeMatchLosses: 0,
  ...overrides,
});

const renderCard = (props: Partial<React.ComponentProps<typeof RankingCard>> = {}) =>
  render(
    <MemoryRouter>
      <RankingCard ranking={makeRanking()} index={0} {...props} />
    </MemoryRouter>
  );

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('RankingCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // axe label-content-name-mismatch: the team link's spoken name must start
  // with the visible name. No "View … team details" label; logo hidden.
  it.each([
    ['detailed', false],
    ['compact', true],
  ])('names the %s team link with the visible team name', (_view, compactView) => {
    renderCard({ compactView });
    const link = screen.getByRole('link', { name: /^Team One/ });
    expect(link).not.toHaveAttribute('aria-label');
    expect(link.querySelector('[aria-hidden="true"]')).toBeInTheDocument();
  });

  describe('detailed (non-compact) view', () => {
    it('shows team name, division, record and power gauge', () => {
      renderCard();
      expect(screen.getByText('Team One')).toBeInTheDocument();
      expect(screen.getByText('Competitive')).toBeInTheDocument();
      expect(screen.getByText('6-2')).toBeInTheDocument();
      expect(screen.getByTestId('power-gauge')).toHaveAttribute('data-score', '71.3');
    });

    it('shows games, win %, SOS and game % stats', () => {
      renderCard();
      expect(screen.getByText('14-6')).toBeInTheDocument();
      expect(screen.getByText('75.0%')).toBeInTheDocument();
      expect(screen.getByText('0.620')).toBeInTheDocument();
      expect(screen.getByText('70.0%')).toBeInTheDocument();
    });

    it('formats rank as division rank with global rank in parentheses', () => {
      renderCard({ ranking: makeRanking({ divisionRank: 2 }), index: 6 });
      expect(screen.getByText('#2 (7)')).toBeInTheDocument();
    });

    it('shows only the global rank in unified view', () => {
      renderCard({ ranking: makeRanking({ divisionRank: 2 }), index: 6, showDivision: true });
      expect(screen.getByText('#7')).toBeInTheDocument();
    });

    it('shows an em dash for win % when the team has not played', () => {
      renderCard({
        ranking: makeRanking({ wins: 0, losses: 0, winPercentage: 0 }),
      });
      expect(screen.getByText('—')).toBeInTheDocument();
    });

    it('shows SOS and game % in a neutral colour when the team has not played', () => {
      renderCard({
        ranking: makeRanking({
          wins: 0,
          losses: 0,
          winPercentage: 0,
          gamesWon: 0,
          gamesLost: 0,
          gameWinPercentage: 0,
          sos: 0.5,
        }),
      });
      expect(screen.getByText('0.500')).toHaveClass('text-muted-foreground');
      expect(screen.getByText('0.0%')).toHaveClass('text-muted-foreground');
    });

    it('keeps the SOS colour when the team has played', () => {
      renderCard();
      expect(screen.getByText('0.620')).toHaveClass('text-orange-800');
    });
  });

  describe('compact view', () => {
    it('shows rank number, name and record', () => {
      renderCard({ compactView: true, index: 3 });
      expect(screen.getByText('4')).toBeInTheDocument();
      expect(screen.getByText('Team One')).toBeInTheDocument();
      expect(screen.getByText('6-2')).toBeInTheDocument();
      expect(screen.getByText('71.3')).toBeInTheDocument();
    });

    it('prefers the division rank in division view', () => {
      renderCard({ compactView: true, ranking: makeRanking({ divisionRank: 1 }), index: 9 });
      expect(screen.getByText('1')).toBeInTheDocument();
      expect(screen.queryByText('10')).not.toBeInTheDocument();
    });

    it('appends the division name when showDivision is on', () => {
      renderCard({ compactView: true, showDivision: true });
      expect(screen.getByText(/· Competitive/u)).toBeInTheDocument();
    });

    it('hides expanded details until the card is clicked', async () => {
      const onToggleExpand = vi.fn();
      renderCard({ compactView: true, onToggleExpand });

      expect(screen.queryByText('Win %')).not.toBeInTheDocument();

      await userEvent.click(screen.getByTestId('entity-card'));
      expect(onToggleExpand).toHaveBeenCalledWith('team-1');
    });

    // A badge opens its own dialog: the same tap must not also expand the card.
    it('does not toggle the card when the badges are tapped', async () => {
      const onToggleExpand = vi.fn();
      renderCard({ compactView: true, onToggleExpand });

      await userEvent.click(screen.getByTestId('badges-team-1'));

      expect(onToggleExpand).not.toHaveBeenCalled();
    });

    it('shows Win %, SOS and a compare link when expanded', () => {
      renderCard({ compactView: true, expandedTeam: 'team-1' });
      expect(screen.getByText('Win %')).toBeInTheDocument();
      expect(screen.getByText('75.0%')).toBeInTheDocument();
      expect(screen.getByText('SOS')).toBeInTheDocument();
      expect(screen.getByText('0.620')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /compare team/i })).toHaveAttribute(
        'href',
        '/compare?team1=team-1'
      );
    });

    // It was a button inside a link: two tab stops for one action, and
    // invalid HTML. Now it is one link that looks like a button.
    it('makes Compare one link, not a button inside a link', () => {
      renderCard({ compactView: true, expandedTeam: 'team-1' });
      const link = screen.getByRole('link', { name: /compare team/i });
      expect(link.querySelector('button')).toBeNull();
      expect(link.parentElement?.closest('a')).toBeNull();
      expect(screen.queryByRole('button', { name: /compare team/i })).not.toBeInTheDocument();
    });

    it('does not toggle the card when Compare is pressed', async () => {
      const onToggleExpand = vi.fn();
      renderCard({ compactView: true, expandedTeam: 'team-1', onToggleExpand });

      await userEvent.click(screen.getByRole('link', { name: /compare team/i }));

      expect(onToggleExpand).not.toHaveBeenCalled();
    });

    // The card only opened on a pointer tap: a keyboard could not reach it and
    // a screen reader was not told it opens.
    describe('the details button', () => {
      it('is a real button that says whether the details are open', () => {
        renderCard({ compactView: true });
        const toggle = screen.getByRole('button', {
          name: 'Power 71.3 Excellent, Team One details',
        });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(toggle).not.toHaveAttribute('aria-controls');
      });

      it('points at the open panel', () => {
        renderCard({ compactView: true, expandedTeam: 'team-1' });
        const toggle = screen.getByRole('button', { name: /Team One details/ });
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        const panelId = toggle.getAttribute('aria-controls');
        expect(panelId).toBeTruthy();
        expect(document.getElementById(panelId ?? '')).toHaveTextContent('Win %');
      });

      it('opens the details from the keyboard, once per press', async () => {
        const user = userEvent.setup();
        const onToggleExpand = vi.fn();
        renderCard({ compactView: true, onToggleExpand });

        // Tab order: the team link, then the details button.
        await user.tab();
        expect(screen.getByRole('link', { name: /^Team One/ })).toHaveFocus();
        await user.tab();
        expect(screen.getByRole('button', { name: /Team One details/ })).toHaveFocus();
        await user.keyboard('{Enter}');

        expect(onToggleExpand).toHaveBeenCalledTimes(1);
        expect(onToggleExpand).toHaveBeenCalledWith('team-1');
      });
    });

    it('shows SOS in a neutral colour when expanded for a team with no matches', () => {
      renderCard({
        compactView: true,
        expandedTeam: 'team-1',
        ranking: makeRanking({ wins: 0, losses: 0, winPercentage: 0, sos: 0.5 }),
      });
      expect(screen.getByText('0.500')).toHaveClass('text-muted-foreground');
    });

    it('does not expand for a different expanded team id', () => {
      renderCard({ compactView: true, expandedTeam: 'someone-else' });
      expect(screen.queryByText('Win %')).not.toBeInTheDocument();
    });
  });

  // The number that orders the rows is the number on show.
  describe('the compact card under another sort', () => {
    const renderSorted = (sortField: React.ComponentProps<typeof RankingCard>['sortField']) =>
      render(
        <MemoryRouter>
          <RankingCard
            ranking={makeRanking({
              streak: 'W3',
              gamesWon: 13,
              gamesLost: 5,
              gameWinPercentage: 0.72,
            })}
            index={0}
            compactView
            sortField={sortField}
            expandedTeam="team-1"
          />
        </MemoryRouter>
      );

    it.each([
      ['powerScore', /^Power 71\.3 .*Team One details$/, ['Win %', 'SOS']],
      ['winPercentage', /^Win % 75\.0% Team One details$/, ['Power', 'SOS']],
      ['sos', /^SOS 0\.620 Team One details$/, ['Power', 'Win %']],
      // Sorts only the desktop table offers, from a shared address.
      ['streak', /^Streak W3 Team One details$/, ['Power', 'Win %', 'SOS']],
      ['gamesWon', /^Games 13-5 Team One details$/, ['Power', 'Win %', 'SOS']],
      ['gameWinPercentage', /^Game % 72\.0% Team One details$/, ['Power', 'Win %', 'SOS']],
      // Wins are in the record under the name.
      ['wins', /^Power 71\.3 .*Team One details$/, ['Win %', 'SOS']],
    ] as const)('sorted by %s', (sortField, name, inPanel) => {
      renderSorted(sortField);
      const button = screen.getByRole('button', { name });
      const panel = document.getElementById(button.getAttribute('aria-controls') ?? '');
      for (const label of inPanel) expect(panel).toHaveTextContent(label);
    });

    it('still says the Power Score band when Power moves into the panel', () => {
      renderSorted('sos');
      expect(screen.getByTitle('Excellent')).toHaveTextContent('71.3 Excellent');
    });
  });
});
