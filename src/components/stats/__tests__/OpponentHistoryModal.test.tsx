import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OpponentHistory, PlayoffMatchInfo } from '@/types/headToHead';

import { OpponentHistoryModal } from '../OpponentHistoryModal';

const mockUseOpponentHistory = vi.fn();
vi.mock('@/hooks/useHeadToHead', () => ({
  useOpponentHistory: (teamId: string, opponentId: string) =>
    mockUseOpponentHistory(teamId, opponentId),
}));

type HistoryMatch = OpponentHistory['matches'][number];

const summary: OpponentHistory['summary'] = {
  team_id: 't1',
  opponent_id: 'opp-1',
  opponent_name: 'Rivals',
  matches_played: 25,
  wins: 13,
  losses: 12,
  win_pct: 52,
  game_wins: 40,
  game_losses: 35,
  last_played_at: null,
};

/** A regular season match that My Team (named first) lost 1-2. */
const makeMatch = (overrides: Partial<HistoryMatch> = {}): HistoryMatch => ({
  id: 'm1',
  team1_id: 't1',
  team2_id: 'opp-1',
  team1_name: 'My Team',
  team2_name: 'Rivals',
  winner_id: 'opp-1',
  winner_name: 'Rivals',
  date: '2026-04-10T00:00:00.000Z',
  location: 'Court 3',
  team1_score: 1,
  team2_score: 2,
  team1_game_wins: 1,
  team2_game_wins: 2,
  playoff: null,
  ...overrides,
});

const playoff = (overrides: Partial<PlayoffMatchInfo> = {}): PlayoffMatchInfo => ({
  seasonName: 'Fall 2025',
  matchType: 'winners',
  round: 1,
  ...overrides,
});

/** One loss and one win in the regular season (named first, then second), one playoff win. */
const mixed = [
  makeMatch({ id: 'r1' }),
  makeMatch({
    id: 'r2',
    team1_id: 'opp-1',
    team2_id: 't1',
    winner_id: 't1',
    team1_game_wins: 0,
    team2_game_wins: 2,
  }),
  makeMatch({
    id: 'p1',
    winner_id: 't1',
    team1_game_wins: 2,
    team2_game_wins: 1,
    date: '2025-11-02T12:00:00Z',
    location: undefined,
    playoff: playoff(),
  }),
];

const loaded = (matches: HistoryMatch[], state = {}) =>
  mockUseOpponentHistory.mockReturnValue({
    data: { summary, matches },
    isLoading: false,
    error: null,
    ...state,
  });

const modal = (onClose = vi.fn()) => (
  <OpponentHistoryModal
    isOpen
    onClose={onClose}
    teamId="t1"
    teamName="My Team"
    opponentId="opp-1"
    opponentName="Rivals"
  />
);
const renderModal = () => render(modal());

const rows = () => screen.queryAllByRole('listitem').map((row) => row.textContent);

describe('OpponentHistoryModal', () => {
  beforeEach(() => {
    mockUseOpponentHistory.mockReset();
  });

  // The dialog prints its title in black poster type; this title's own bold
  // must not undo that.
  it('leaves the title in poster weight', () => {
    mockUseOpponentHistory.mockReturnValue({ data: undefined, isLoading: true });
    renderModal();
    const paperTitle = screen.getByRole('heading', { name: 'Head-to-Head vs Rivals' });
    expect(paperTitle).toHaveClass('font-black', 'text-xl');
    expect(paperTitle).not.toHaveClass('font-bold');
  });

  it('opens with its title and a loading view while the history loads', () => {
    mockUseOpponentHistory.mockReturnValue({ data: undefined, isLoading: true });
    renderModal();
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      'Every match My Team has played against Rivals.'
    );
    expect(screen.getByText('Loading matches...')).toBeInTheDocument();
    expect(screen.queryByText(/Games/)).not.toBeInTheDocument();
  });

  // A failed read used to draw nothing, so the button seemed to do nothing.
  it('says so when the history cannot load, and reads again on Try again', async () => {
    const refetch = vi.fn();
    mockUseOpponentHistory.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error('network'),
      refetch,
    });
    renderModal();

    expect(screen.getByRole('alert')).toHaveTextContent('Match list could not load');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('does not say "No matches found" while the read waits for a signal', () => {
    mockUseOpponentHistory.mockReturnValue({
      data: undefined,
      isLoading: false,
      isPaused: true,
      error: null,
      refetch: vi.fn(),
    });
    renderModal();

    expect(screen.queryByText('No matches found')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('You’re offline.');
  });

  it('keeps a loaded list when a later refresh fails', () => {
    loaded(mixed, { error: new Error('network') });
    renderModal();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(rows()).toHaveLength(3);
  });

  it('says so when there is no match at all', () => {
    mockUseOpponentHistory.mockReturnValue({ data: null, isLoading: false, error: null });
    renderModal();
    expect(screen.getByText('No matches found')).toBeInTheDocument();
  });

  it('puts the viewing team on the left, with the score and games counted from the rows', () => {
    loaded(mixed);
    renderModal();

    const score = screen.getByText('2–1', { selector: '.text-3xl' });
    expect(score.previousElementSibling).toHaveTextContent('My Team');
    expect(score.parentElement?.lastElementChild).toHaveTextContent('Rivals');
    expect(screen.getByText('3 matches · Games 5–3')).toBeInTheDocument();
    // Read aloud, the numbers have an owner.
    expect(screen.getByText('2 wins, 1 loss against')).toHaveClass('sr-only');
  });

  it('shows ties in the score', () => {
    loaded([
      ...mixed,
      makeMatch({ id: 't', winner_id: null, team1_game_wins: 1, team2_game_wins: 1 }),
    ]);
    renderModal();
    expect(screen.getByText('2–1–1')).toBeInTheDocument();
    expect(screen.getByText('4 matches · Games 6–4')).toBeInTheDocument();
    expect(screen.getByText('2 wins, 1 loss, 1 tie against')).toBeInTheDocument();
  });

  it('gives a regular match its date and a playoff match its season and round, never a date', () => {
    loaded(mixed);
    renderModal();
    expect(rows()).toEqual([
      'LTHU 04.09.26Regular season · Court 31–2Loss, 1 to 2',
      'WTHU 04.09.26Regular season · Court 32–0Win, 2 to 0',
      'WFall 2025Playoffs · Winners round 12–1Win, 2 to 1',
    ]);
  });

  it.each([
    [{ matchType: 'losers', round: 3 }, 'Playoffs · Losers round 3'],
    [{ matchType: 'finals', round: 2 }, 'Playoffs · Grand final'],
    [{ matchType: 'play-in-2', round: 1 }, 'Playoffs · Play-in'],
  ])('names the playoff round of %o', (info, label) => {
    loaded([makeMatch({ playoff: playoff(info) })]);
    renderModal();
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('shows a playoff match with no season as playoffs, with no date', () => {
    loaded([makeMatch({ location: undefined, playoff: playoff({ seasonName: null }) })]);
    renderModal();
    expect(rows()).toEqual(['LPlayoffs · Winners round 11–2Loss, 1 to 2']);
  });

  it('prints FINAL when the game counts disagree with the winner, and still counts them', () => {
    loaded([makeMatch({ winner_id: 't1' })]);
    renderModal();
    expect(screen.getByText('FINAL')).toBeInTheDocument();
    expect(screen.getByText('1 match · Games 1–2')).toBeInTheDocument();
  });

  it('filters the list, and the score and games follow', async () => {
    loaded(mixed);
    renderModal();
    const button = (name: string) => screen.getByRole('button', { name });
    expect(button('All 3')).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(button('Regular'));
    expect(button('Regular')).toHaveAttribute('aria-pressed', 'true');
    expect(button('All 3')).toHaveAttribute('aria-pressed', 'false');
    expect(rows()).toHaveLength(2);
    expect(screen.getByText('1–1')).toBeInTheDocument();
    expect(screen.getByText('2 matches · Games 3–2')).toBeInTheDocument();

    await userEvent.click(button('Playoffs'));
    expect(rows()).toHaveLength(1);
    expect(screen.getByText('1–0')).toBeInTheDocument();
    expect(screen.getByText('1 match · Games 2–1')).toBeInTheDocument();
    // jsdom does no layout: the class pins the 44px tap height.
    expect(button('Playoffs')).toHaveClass('min-h-11');
  });

  // The database function returns at most 20 matches.
  it('uses the full record and drops the filter when the list may be cut', () => {
    loaded(Array.from({ length: 20 }, (_, i) => makeMatch({ id: `m${i}` })));
    renderModal();
    expect(screen.getByText('The newest 20 matches')).toBeInTheDocument();
    expect(screen.getByText('13–12')).toBeInTheDocument();
    expect(screen.getByText('25 matches · Games 40–35')).toBeInTheDocument();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
  });

  it('claims no date and no type when the playoff read failed', () => {
    loaded(mixed.map((match) => ({ ...match, playoff: undefined })));
    renderModal();
    expect(rows()).toEqual([
      'LCourt 31–2Loss, 1 to 2',
      'WCourt 32–0Win, 2 to 0',
      'W2–1Win, 2 to 1',
    ]);
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(screen.getByText('3 matches · Games 5–3')).toBeInTheDocument();
  });

  it('gives focus back to the button that opened it', async () => {
    loaded(mixed);
    const Page = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open
          </button>
          {open && modal(vi.fn(() => setOpen(false)))}
        </>
      );
    };
    render(<Page />);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus());
  });

  // The viewing team is 't1'. Its own result must drive the letter, whichever
  // side of the fixture it sits on. Ids decide, never names: teams.name is not
  // unique, and a name comparison read every result between two teams with the
  // same name as a loss.
  it.each([
    ['L', 't1', 'opp-1', 'opp-1'],
    ['W', 't1', 'opp-1', 't1'],
    ['W', 'opp-1', 't1', 't1'],
    ['L', 'opp-1', 't1', 'opp-1'],
    ['T', 't1', 'opp-1', null],
  ])('shows %s for %s against %s, won by %s', (letter, team1_id, team2_id, winner_id) => {
    loaded([
      makeMatch({ team1_id, team2_id, winner_id, team1_name: 'Rivals', winner_name: 'Rivals' }),
    ]);
    renderModal();
    const mark = within(screen.getByRole('listitem')).getByText(letter);
    expect(mark).toHaveClass(
      { W: 'text-success', L: 'text-destructive-text', T: 'text-muted-foreground' }[letter] ?? ''
    );
  });
});
