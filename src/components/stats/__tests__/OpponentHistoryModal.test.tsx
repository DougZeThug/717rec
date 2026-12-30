import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { createMemoryRouter, MemoryRouter, RouterProvider, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { __resetEntryMemoryForTests } from '@/hooks/useEntryState';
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
  last_met: null,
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
  seasonId: 's-fall',
  seasonName: 'Fall 2025',
  bracketId: 'b1',
  championId: null,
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

const modal = (onClose = vi.fn(), hasOwnAddress = false) => (
  <OpponentHistoryModal
    isOpen
    hasOwnAddress={hasOwnAddress}
    onClose={onClose}
    teamId="t1"
    teamName="My Team"
    opponentId="opp-1"
    opponentName="Rivals"
  />
);
const renderModal = () => render(modal(), { wrapper: MemoryRouter });

const rows = () => screen.queryAllByRole('listitem').map((row) => row.textContent);

describe('OpponentHistoryModal', () => {
  beforeEach(() => {
    __resetEntryMemoryForTests();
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
    expect(screen.getByText('2–1–1', { selector: '.text-3xl' })).toBeInTheDocument();
    expect(screen.getByText('4 matches · Games 6–4')).toBeInTheDocument();
    expect(screen.getByText('2 wins, 1 loss, 1 tie against')).toBeInTheDocument();
  });

  // Two wins with the same score in one bracket looked like a match stored twice.
  it.each([
    ['t1', ['Won the title', 'Forced a reset', 'Dropped to the losers’ bracket']],
    ['opp-1', ['Lost the title', 'Had to play a reset', 'Sent them to the losers’ bracket']],
  ])('tells two finals apart, from the side of %s', (viewer, told) => {
    const final = (id: string, winner_id: string, matchType: string, round: number) =>
      makeMatch({
        id,
        winner_id,
        team1_game_wins: winner_id === 't1' ? 2 : 0,
        team2_game_wins: winner_id === 't1' ? 0 : 2,
        playoff: playoff({ seasonName: 'Fall 2026', matchType, round, championId: 't1' }),
      });
    loaded([
      final('reset', 't1', 'finals', 2),
      final('final', 't1', 'finals', 1),
      final('w3', 'opp-1', 'winners', 3),
    ]);
    render(
      <OpponentHistoryModal
        isOpen
        onClose={vi.fn()}
        teamId={viewer}
        teamName="My Team"
        opponentId="other"
        opponentName="Rivals"
      />,
      { wrapper: MemoryRouter }
    );
    const [reset, first, winners] = rows();
    expect(reset).toContain(`Bracket resetFall 2026 · ${told[0]}`);
    expect(first).toContain(`Grand finalFall 2026 · ${told[1]}`);
    expect(winners).toContain(`Winners round 3Fall 2026 · ${told[2]}`);
  });

  it('keeps the neutral label and links to the season when the order of two finals is unknown', () => {
    const final = playoff({ matchType: 'finals', round: 6 });
    loaded([makeMatch({ id: 'f1', playoff: final }), makeMatch({ id: 'f2', playoff: final })]);
    renderModal();
    expect(screen.getAllByText('Grand final')).toHaveLength(2);
    expect(screen.queryByText(/title|reset/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'See the season in History' })[0]).toHaveAttribute(
      'href',
      '/history#season-s-fall'
    );
  });

  it('heads the two groups with their counts, in All only', async () => {
    loaded(mixed);
    renderModal();
    const headings = () =>
      screen.queryAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
    expect(headings()).toEqual(['Regular season · 2', 'Playoffs · 1']);

    await userEvent.click(screen.getByRole('button', { name: /^Playoffs/ }));
    expect(headings()).toEqual([]);
  });

  // jsdom does no layout: this pins which box scrolls.
  it('scrolls the rows only: teams, filter and Close are outside the scrolling box', () => {
    loaded(mixed);
    renderModal();
    const list = screen.getByRole('region', { name: 'Matches' });
    expect(list).toHaveClass('overflow-y-auto');
    expect(list).toHaveAttribute('tabindex', '0');
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).queryByRole('button')).not.toBeInTheDocument();
    expect(within(list).queryByRole('link', { name: 'Rivals' })).not.toBeInTheDocument();
  });

  it('opens the opponent’s page from its name, and closes', async () => {
    const onClose = vi.fn();
    const Address = () => <p>at {useLocation().pathname}</p>;
    loaded(mixed);
    render(
      <>
        {modal(onClose)}
        <Address />
      </>,
      { wrapper: MemoryRouter }
    );
    await userEvent.click(screen.getByRole('link', { name: 'Rivals' }));
    expect(screen.getByText('at /teams/opp-1')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('with its own address', () => {
    const onClose = vi.fn();
    const visit = () => {
      const router = createMemoryRouter(
        [
          { path: '/compare', element: modal(onClose, true) },
          { path: '/teams/:id', element: <p>The opponent’s page</p> },
        ],
        { initialEntries: ['/compare'] }
      );
      render(<RouterProvider router={router} />);
      return router;
    };
    const pressed = () =>
      screen.getAllByRole('button', { pressed: true }).map((button) => button.textContent);

    it('stays open for Back, with the filter, the score and the list as they were', async () => {
      loaded(mixed);
      const router = visit();
      // First visit: focus goes to the first control, as in every dialog.
      expect(screen.getByRole('button', { name: /^All/ })).toHaveFocus();
      await userEvent.click(screen.getByRole('button', { name: /^Playoffs/ }));
      const before = screen.getByRole('dialog').textContent;
      const height = screen.getByRole('region', { name: 'Matches' }).style.flexBasis;

      await userEvent.click(screen.getByRole('link', { name: 'Rivals' }));
      expect(screen.getByText('The opponent’s page')).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();

      await act(() => router.navigate(-1));
      expect(pressed()).toEqual([expect.stringMatching(/^Playoffs/)]);
      expect(screen.getByRole('dialog').textContent).toBe(before);
      expect(screen.getByRole('region', { name: 'Matches' }).style.flexBasis).toBe(height);
      // RouteFocusManager gives the focus to the link: it takes it from the dialog only.
      expect(screen.getByRole('dialog')).toHaveFocus();
      const link = screen.getByRole('link', { name: 'Rivals' });
      expect(link).toHaveAttribute('id', link.dataset.returnTo);
    });

    it('starts at All again on a new visit', async () => {
      loaded(mixed);
      const router = visit();
      await userEvent.click(screen.getByRole('button', { name: /^Playoffs/ }));
      await act(() => router.navigate('/teams/opp-1'));
      await act(() => router.navigate('/compare'));
      expect(pressed()).toEqual([expect.stringMatching(/^All/)]);
    });
  });

  describe('from a link to one match', () => {
    const show = (linkedMatch: string, matches = mixed) => {
      loaded(matches);
      return render(
        <MemoryRouter>
          <OpponentHistoryModal
            isOpen
            onClose={vi.fn()}
            teamId="t1"
            teamName="My Team"
            opponentId="opp-1"
            opponentName="Rivals"
            hasOwnAddress
            linkedMatch={linkedMatch}
          />
        </MemoryRouter>
      );
    };

    it('marks that row alone, and puts the reader on it', () => {
      __resetEntryMemoryForTests();
      show('r2');
      const rows = screen.getAllByRole('listitem');
      expect(rows.map((row) => within(row).queryByText('The match you opened') !== null)).toEqual([
        false,
        true,
        false,
      ]);
      expect(rows[1]).toHaveFocus();
    });

    it('tells two matches apart whose ids start the same', () => {
      show('12345678-b', [makeMatch({ id: '12345678-a' }), makeMatch({ id: '12345678-b' })]);
      expect(screen.getAllByText('The match you opened')).toHaveLength(1);
      expect(screen.getAllByRole('listitem')[1]).toHaveFocus();
    });

    it('says so when the list does not hold that match', () => {
      show('gone');
      expect(screen.getByText('The match you opened is not in this list.')).toBeInTheDocument();
      expect(screen.queryByText('The match you opened')).not.toBeInTheDocument();
    });
  });

  it('gives a regular match its date and a playoff match its season and round, never a date', () => {
    loaded(mixed);
    renderModal();
    expect(rows()).toEqual([
      'LTHU 04.09.26Regular season · Court 31–2Loss, 1 to 2',
      'WTHU 04.09.26Regular season · Court 32–0Win, 2 to 0',
      'WWinners round 1Fall 20252–1Win, 2 to 1',
    ]);
  });

  it.each([
    [{ matchType: 'losers', round: 3 }, 'Losers round 3'],
    [{ matchType: 'finals', round: 2 }, 'Grand final'],
    [{ matchType: 'play-in-2', round: 1 }, 'Play-in'],
  ])('names the playoff round of %o', (info, label) => {
    loaded([makeMatch({ playoff: playoff(info) })]);
    renderModal();
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it('shows a playoff match with no season as its round, with no date', () => {
    loaded([makeMatch({ location: undefined, playoff: playoff({ seasonName: null }) })]);
    renderModal();
    expect(rows()).toEqual(['LWinners round 11–2Loss, 1 to 2']);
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
    // Each button prints its own record, before the first press.
    const all = 'All, 2 wins, 1 loss';
    const regular = 'Regular, 1 win, 1 loss';
    const playoffs = 'Playoffs, 1 win, 0 losses';
    expect(button(all)).toHaveTextContent('All2–1');
    expect(button(all)).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(button(regular));
    expect(button(regular)).toHaveAttribute('aria-pressed', 'true');
    expect(button(all)).toHaveAttribute('aria-pressed', 'false');
    expect(rows()).toHaveLength(2);
    expect(screen.getByText('1–1', { selector: '.text-3xl' })).toBeInTheDocument();
    expect(screen.getByText('2 matches · Games 3–2')).toBeInTheDocument();

    await userEvent.click(button(playoffs));
    expect(rows()).toHaveLength(1);
    expect(screen.getByText('1–0', { selector: '.text-3xl' })).toBeInTheDocument();
    expect(screen.getByText('1 match · Games 2–1')).toBeInTheDocument();
    // jsdom does no layout: the class pins the 44px tap height.
    expect(button(playoffs)).toHaveClass('min-h-11');
  });

  // jsdom does no layout, so the style is what this pins. The dialog is centred:
  // a list that got shorter moved the filter away from the finger.
  it('keeps the height of the whole list under every filter', async () => {
    loaded(mixed);
    const real = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = real(element, pseudo);
      if (element.getAttribute('aria-label') === 'Matches') {
        Object.defineProperty(style, 'height', { value: '312.5px' });
      }
      return style;
    });
    onTestFinished(() => spy.mockRestore());
    renderModal();
    const list = () => screen.getByRole('region', { name: 'Matches' });
    const press = (name: RegExp) => userEvent.click(screen.getByRole('button', { name }));
    expect(list().style.flexBasis).toBe('');

    await press(/^Playoffs, /);
    expect(list().style.flexBasis).toBe('312.5px');
    await press(/^Regular, /);
    expect(list().style.flexBasis).toBe('312.5px');
    await press(/^All, /);
    expect(list().style.flexBasis).toBe('');
  });

  // The database function returns at most 20 matches.
  it('uses the full record and drops the filter when the list may be cut', () => {
    loaded(
      Array.from({ length: 20 }, (_, i) =>
        makeMatch({ id: `m${i}`, playoff: i < 15 ? null : playoff() })
      )
    );
    renderModal();
    // The groups keep their names, with no count: more matches can exist.
    expect(screen.getByRole('heading', { name: 'Regular season' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Playoffs' })).toBeInTheDocument();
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
    render(<Page />, { wrapper: MemoryRouter });
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus());
  });

  // Back closes the open list after the page before it is drawn. The page frame
  // is on both pages, and focus there took it from the link the reader pressed.
  it('leaves the focus alone when the reader went Back to another page', async () => {
    loaded(mixed);
    window.history.replaceState(null, '', '/compare');
    const Page = ({ at }: { at: 'arriving' | 'compare' | 'team' }) => (
      <main tabIndex={-1}>
        {at === 'compare' && modal(vi.fn())}
        {at === 'team' && <a href="/compare">The row</a>}
      </main>
    );
    const { rerender } = render(<Page at="arriving" />, { wrapper: MemoryRouter });
    screen.getByRole('main').focus();
    rerender(<Page at="compare" />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    window.history.replaceState(null, '', '/teams/t1');
    rerender(<Page at="team" />);
    const link = screen.getByRole('link', { name: 'The row' });
    link.focus();
    // The list gives its focus away in a timeout of 0 after it is gone.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(link).toHaveFocus();
    window.history.replaceState(null, '', '/');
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
