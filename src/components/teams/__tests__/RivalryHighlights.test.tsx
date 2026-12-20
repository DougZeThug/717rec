import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import RivalryHighlights from '@/components/teams/RivalryHighlights';
import type { HeadToHeadRecord } from '@/types/headToHead';

const mockUseHeadToHead = vi.fn();

vi.mock('@/hooks/useHeadToHead', () => ({
  useHeadToHead: (teamId: string) => mockUseHeadToHead(teamId),
}));

vi.mock('@/components/ui/team', () => ({
  TeamLogo: ({ teamName }: { teamName: string }) => <img alt={teamName} src="" />,
}));

// Radix Collapsible drives the non-standalone wrapper, and jsdom implements
// none of the pointer-capture API it calls.
beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

const record = (overrides: Partial<HeadToHeadRecord>): HeadToHeadRecord => ({
  team_id: 'me',
  opponent_id: 'opp',
  opponent_name: 'Opponent',
  opponent_image_url: undefined,
  matches_played: 10,
  wins: 5,
  losses: 5,
  game_wins: 10,
  game_losses: 10,
  win_pct: 50,
  last_played_at: null,
  ...overrides,
});

// |wins - losses| <= 1 and 3+ matches makes this the closest rivalry.
const evenRival = record({
  opponent_id: 'rival-1',
  opponent_name: 'Rail Riders',
  matches_played: 9,
  wins: 5,
  losses: 4,
  win_pct: 56,
});

const lopsidedWin = (win_pct: number) =>
  record({
    opponent_id: 'dom-1',
    opponent_name: 'Bag Bandits',
    matches_played: 10,
    wins: 9,
    losses: 1,
    win_pct,
  });

const lopsidedLoss = (win_pct: number) =>
  record({
    opponent_id: 'nem-1',
    opponent_name: 'Corn Stars',
    matches_played: 10,
    wins: 1,
    losses: 9,
    win_pct,
  });

const setRecords = (records: HeadToHeadRecord[], isLoading = false) => {
  mockUseHeadToHead.mockReturnValue({ data: records, isLoading });
};

beforeEach(() => {
  vi.clearAllMocks();
});

// The section renders inside a router on the real page, so the test does too.
const renderHighlights = (props: { standalone?: boolean } = {}) =>
  render(
    <MemoryRouter>
      <RivalryHighlights teamId="me" {...props} />
    </MemoryRouter>
  );

describe('RivalryHighlights', () => {
  it('renders nothing while the records are still loading', () => {
    setRecords([], true);
    const { container } = renderHighlights({ standalone: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when no opponent qualifies as a rivalry', () => {
    // Two matches is below the three-match minimum, so nothing classifies.
    setRecords([record({ matches_played: 2, wins: 1, losses: 1 })]);
    const { container } = renderHighlights({ standalone: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('renders a card for each of the three rivalry kinds', () => {
    setRecords([evenRival, lopsidedWin(90), lopsidedLoss(10)]);
    renderHighlights({ standalone: true });

    expect(screen.getByText('Top Rival')).toBeInTheDocument();
    expect(screen.getByText('Rail Riders')).toBeInTheDocument();
    expect(screen.getByText('5–4 all-time')).toHaveAttribute('aria-hidden', 'true');
    // A screen reader hears words, not a dash that can read as "minus".
    expect(screen.getByText('5 wins, 4 losses all-time')).toHaveClass('sr-only');

    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    expect(screen.getByText('Corn Stars')).toBeInTheDocument();
    expect(screen.getAllByText('9–1 all-time')).toHaveLength(1);
    expect(screen.getAllByText('1–9 all-time')).toHaveLength(1);
  });

  it('labels a runaway record "Dominated" and a merely good one "Favorite"', () => {
    setRecords([lopsidedWin(90)]);
    const { unmount } = renderHighlights({ standalone: true });
    expect(screen.getByText('Dominated')).toBeInTheDocument();
    unmount();

    setRecords([lopsidedWin(75)]);
    renderHighlights({ standalone: true });
    expect(screen.getByText('Favorite')).toBeInTheDocument();
  });

  it('labels a hopeless record "Nemesis" and a merely bad one "Tough Matchup"', () => {
    setRecords([lopsidedLoss(10)]);
    const { unmount } = renderHighlights({ standalone: true });
    expect(screen.getByText('Nemesis')).toBeInTheDocument();
    unmount();

    setRecords([lopsidedLoss(25)]);
    renderHighlights({ standalone: true });
    expect(screen.getByText('Tough Matchup')).toBeInTheDocument();
  });

  // They were buttons that navigated in code: no new tab, no long-press, no
  // address for a screen reader to read out.
  it('makes each card a real link to the opponent', () => {
    setRecords([evenRival, lopsidedWin(90), lopsidedLoss(10)]);
    renderHighlights({ standalone: true });

    expect(screen.getByRole('link', { name: /Rail Riders/ })).toHaveAttribute(
      'href',
      '/teams/rail-riders'
    );
    expect(screen.getByRole('link', { name: /Bag Bandits/ })).toHaveAttribute(
      'href',
      '/teams/bag-bandits'
    );
    expect(screen.getByRole('link', { name: /Corn Stars/ })).toHaveAttribute(
      'href',
      '/teams/corn-stars'
    );
    expect(screen.queryByRole('button', { name: /Rail Riders/ })).not.toBeInTheDocument();
  });

  it('opens the opponent when a card is pressed', async () => {
    const user = userEvent.setup();
    setRecords([evenRival]);
    render(
      <MemoryRouter initialEntries={['/teams/me']}>
        <Routes>
          <Route path="/teams/me" element={<RivalryHighlights teamId="me" standalone />} />
          <Route path="/teams/:slug" element={<p>Opened team page</p>} />
        </Routes>
      </MemoryRouter>
    );

    await user.click(screen.getByRole('link', { name: /Rail Riders/ }));

    expect(screen.getByText('Opened team page')).toBeInTheDocument();
  });

  it('wraps the cards in a collapsible section that names the top rival when not standalone', async () => {
    const user = userEvent.setup();
    setRecords([evenRival]);
    renderHighlights();

    // Collapsed: the section summarises, the card itself is not mounted.
    expect(screen.getByText('vs. Rail Riders')).toBeInTheDocument();
    expect(screen.queryByText('Top Rival')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Rivalry Highlights/ }));

    expect(screen.getByText('Top Rival')).toBeInTheDocument();
  });
});
