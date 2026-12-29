import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Hook mocks (children render for real) ────────────────────────────────────

const mockToast = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useToast', () => ({
  toast: mockToast,
  useToast: () => ({ toast: mockToast }),
}));

const mockPlayRoundSaved = vi.hoisted(() => vi.fn());
const mockSetSoundEnabled = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/live-scoring/useRoundSavedSound', () => ({
  useRoundSavedSound: () => ({
    soundEnabled: false,
    setSoundEnabled: mockSetSoundEnabled,
    playRoundSaved: mockPlayRoundSaved,
  }),
}));

const mockSubmitRound = {
  mutate: vi.fn(),
  mutateAsync: vi.fn(),
  isPending: false,
  isPaused: false,
};
const mockUndoLastRound = { mutate: vi.fn(), isPending: false };
const mockStartGame = { mutate: vi.fn(), isPending: false };
const mockConfirmGameComplete = { mutate: vi.fn(), isPending: false };
const mockReopenGame = { mutate: vi.fn(), isPending: false };
const mockFinalize = { mutate: vi.fn(), isPending: false, isError: false, error: null as unknown };
const mockReopen = { mutate: vi.fn(), isPending: false };
const mockAddPlayer = { mutate: vi.fn(), isPending: false };

vi.mock('@/hooks/live-scoring/useRoundMutations', () => ({
  useRoundMutations: () => ({ submitRound: mockSubmitRound, undoLastRound: mockUndoLastRound }),
}));

vi.mock('@/hooks/live-scoring/useGameFlow', () => ({
  useGameFlow: () => ({
    startGame: mockStartGame,
    confirmGameComplete: mockConfirmGameComplete,
    reopenGame: mockReopenGame,
  }),
}));

vi.mock('@/hooks/live-scoring/useFinalizeMatch', () => ({
  useFinalizeMatch: () => ({ finalize: mockFinalize, reopen: mockReopen }),
}));

vi.mock('@/hooks/live-scoring/useTeamPlayers', () => ({
  useTeamPlayers: (teamId: string | undefined) => ({
    players:
      teamId === 'team-1'
        ? [
            {
              id: 'p1',
              team_id: 'team-1',
              display_name: 'Doug',
              profile_id: null,
              is_active: true,
              created_at: '',
            },
            {
              id: 'p2',
              team_id: 'team-1',
              display_name: 'Bill',
              profile_id: null,
              is_active: true,
              created_at: '',
            },
          ]
        : [
            {
              id: 'p3',
              team_id: 'team-2',
              display_name: 'Sara',
              profile_id: null,
              is_active: true,
              created_at: '',
            },
            {
              id: 'p4',
              team_id: 'team-2',
              display_name: 'Anne',
              profile_id: null,
              is_active: true,
              created_at: '',
            },
          ],
    isLoading: false,
    error: null,
    addPlayer: mockAddPlayer,
  }),
}));

import { liveScoringKeys } from '@/hooks/live-scoring/liveScoringKeys';
import { deriveLiveMatch } from '@/hooks/live-scoring/useLiveMatch';
import type { LiveMatchBundle } from '@/services/liveScoring/LiveMatchService';
import { expectNoAxeViolations } from '@/test/a11y';
import { BusinessLogicError, DuplicateRoundError } from '@/types/errors';

import { LiveMatchView } from '../LiveMatchView';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const baseMatch = {
  id: 'match-1',
  season_id: 'season-1',
  date: '2026-07-08T18:00:00Z',
  location: null,
  best_of: 3,
  iscompleted: false,
  winner_id: null,
  team1_id: 'team-1',
  team2_id: 'team-2',
  team1_game_wins: 0,
  team2_game_wins: 0,
  team1: { id: 'team-1', name: 'Baggers', logo_url: null, image_url: null },
  team2: { id: 'team-2', name: 'Tossers', logo_url: null, image_url: null },
};

const makeBundle = (overrides: Partial<LiveMatchBundle> = {}): LiveMatchBundle =>
  ({
    match: { ...baseMatch },
    games: [],
    rounds: [],
    gamePlayers: [],
    ...overrides,
  }) as LiveMatchBundle;

const game = (overrides: Record<string, unknown> = {}) =>
  ({
    id: 'game-1',
    match_id: 'match-1',
    game_number: 1,
    team1_score: null,
    team2_score: null,
    status: 'in_progress',
    winner_team_id: null,
    started_at: '',
    completed_at: null,
    created_at: null,
    updated_at: '2026-11-20T01:23:45.123456+00:00',
    ...overrides,
  }) as LiveMatchBundle['games'][number];

const round = (overrides: Record<string, unknown> = {}) =>
  ({
    id: `round-${overrides.round_number ?? 1}-${overrides.game_id ?? 'game-1'}`,
    match_id: 'match-1',
    game_id: 'game-1',
    round_number: 1,
    team1_score: 8,
    team2_score: 5,
    net_points: 3,
    winner_team: 1,
    team1_thrower_id: 'p1',
    team2_thrower_id: 'p3',
    team1_bags_in: null,
    team1_bags_on: null,
    team1_bags_off: null,
    team2_bags_in: null,
    team2_bags_on: null,
    team2_bags_off: null,
    entered_by_user_id: 'user-1',
    created_at: '',
    ...overrides,
  }) as LiveMatchBundle['rounds'][number];

const gamePlayers = (gameId: string): LiveMatchBundle['gamePlayers'] => [
  { id: 'gp1', game_id: gameId, team_id: 'team-1', player_id: 'p1', slot: 1, created_at: '' },
  { id: 'gp2', game_id: gameId, team_id: 'team-1', player_id: 'p2', slot: 2, created_at: '' },
  { id: 'gp3', game_id: gameId, team_id: 'team-2', player_id: 'p3', slot: 1, created_at: '' },
  { id: 'gp4', game_id: gameId, team_id: 'team-2', player_id: 'p4', slot: 2, created_at: '' },
];

const gridButton = (grid: HTMLElement, label: string): HTMLButtonElement => {
  const button = Array.from(grid.querySelectorAll('button')).find((b) => b.textContent === label);
  if (!button) throw new Error(`No score button labelled ${label}`);
  return button;
};

/**
 * The panel counts rounds parked offline straight off the mutation cache, so
 * this subtree needs a client even though every hook around it is mocked — the
 * same one it has in the app.
 */
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
});

const viewElement = (
  bundle: LiveMatchBundle,
  { canScore = true, isAdmin = false }: { canScore?: boolean; isAdmin?: boolean } = {}
) => (
  <QueryClientProvider client={queryClient}>
    <LiveMatchView
      matchId="match-1"
      bundle={bundle}
      derived={deriveLiveMatch(bundle)}
      canScore={canScore}
      isAdmin={isAdmin}
      realtimeStatus="SUBSCRIBED"
    />
  </QueryClientProvider>
);

const renderView = (
  bundle: LiveMatchBundle,
  options: { canScore?: boolean; isAdmin?: boolean } = {}
) => render(viewElement(bundle, options));

beforeEach(() => {
  vi.clearAllMocks();
  mockSubmitRound.mutateAsync.mockImplementation(() => Promise.resolve());
  mockSubmitRound.isPending = false;
  mockSubmitRound.isPaused = false;
  localStorage.clear();
  onlineManager.setOnline(true);
  mockFinalize.isError = false;
  mockFinalize.error = null;
});

afterEach(() => {
  // Never leave a sibling test file believing the browser is offline.
  onlineManager.setOnline(true);
});

// ─── States ───────────────────────────────────────────────────────────────────

describe('component accessibility', () => {
  it('has no WCAG 2 A/AA axe violations in pre-game setup', async () => {
    const { container } = renderView(makeBundle());

    await expectNoAxeViolations(container);
  });

  it('has no WCAG 2 A/AA axe violations in active scoring view', async () => {
    const { container } = renderView(
      makeBundle({
        games: [game()],
        rounds: [round()],
        gamePlayers: gamePlayers('game-1'),
      })
    );

    await expectNoAxeViolations(container);
  });
});

describe('pre-game state', () => {
  it('shows Game 1 setup for a scorer', () => {
    renderView(makeBundle());
    expect(screen.getByText('Game 1 setup')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start game 1/i })).toBeInTheDocument();
  });

  it('shows a waiting message for spectators', () => {
    renderView(makeBundle(), { canScore: false });
    expect(screen.getByText(/waiting for a scorekeeper/i)).toBeInTheDocument();
    expect(screen.getByText('View only')).toBeInTheDocument();
  });
});

describe('in-game state', () => {
  const inGameBundle = () =>
    makeBundle({
      games: [game()],
      rounds: [round()],
      gamePlayers: gamePlayers('game-1'),
    });

  it('shows the folded scoreboard, throwers, input and log', () => {
    renderView(inGameBundle());

    expect(screen.getByTestId('team1-total')).toHaveTextContent('3');
    expect(screen.getByTestId('team2-total')).toHaveTextContent('0');
    expect(screen.getByRole('button', { name: /save round/i })).toBeInTheDocument();
    // Rotation: p1/p3 threw round 1, so p2/p4 are up.
    expect(screen.getByRole('button', { name: 'Bill' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Anne' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('list', { name: /round history/i })).toBeInTheDocument();
  });

  it('submits a round with the rotated throwers and next round number', async () => {
    renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    expect(mockSubmitRound.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId: 'game-1',
        roundNumber: 2,
        team1Score: 9,
        team2Score: 0,
        team1ThrowerId: 'p2',
        team2ThrowerId: 'p4',
      })
    );
  });

  // The rotation is only a default. A pair can swap who throws, and the
  // scorer's pick must survive picking the other side's thrower too.
  it('submits the throwers the scorer picks instead of the rotated pair', async () => {
    renderView(inGameBundle());

    await userEvent.click(screen.getByRole('button', { name: 'Doug' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sara' }));

    expect(screen.getByRole('button', { name: 'Doug' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Sara' })).toHaveAttribute('aria-pressed', 'true');

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '7'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    expect(mockSubmitRound.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        roundNumber: 2,
        team1ThrowerId: 'p1',
        team2ThrowerId: 'p3',
      })
    );
  });

  // Saving is an ordinary request and works whether or not the realtime channel
  // is up, but nothing on screen used to say so.
  it('confirms the round it just saved', async () => {
    const { rerender } = renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    // The saved round is in the log, so the screen is on round 3.
    rerender(
      viewElement(
        makeBundle({
          games: [game()],
          rounds: [
            round(),
            round({ round_number: 2, team1_score: 9, net_points: 9, winner_team: 1 }),
          ],
          gamePlayers: gamePlayers('game-1'),
        })
      )
    );
    expect(await screen.findByText('Round 2 saved to the league.')).toBeInTheDocument();
  });

  // A line that came and went above the grids moved every score button while
  // the scorer was tapping. It sits under Save Round, and is there from the start.
  it('keeps the status line below the score input, so the grids do not move', () => {
    renderView(inGameBundle());

    const position = screen
      .getByRole('button', { name: /save round/i })
      .compareDocumentPosition(screen.getByTestId('round-status'));
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // UX audit LS-03. A round filed with no signal is held by the query cache and
  // sent when the connection returns. That leaves the save "pending" for as long
  // as the signal is gone, which used to be indistinguishable from "saving".
  describe('with no signal', () => {
    it('files the round and lets the scorer carry on to the next one', async () => {
      onlineManager.setOnline(false);
      renderView(inGameBundle());

      const grids = screen.getAllByRole('group');
      await userEvent.click(gridButton(grids[0], '9'));
      await userEvent.click(gridButton(grids[1], '0'));
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));

      // Fired, not awaited: a parked save never settles, so awaiting it would
      // strand the scorer on a round they have already filed.
      await waitFor(() => expect(mockSubmitRound.mutate).toHaveBeenCalled());
      expect(mockSubmitRound.mutateAsync).not.toHaveBeenCalled();

      const after = screen.getAllByRole('group');
      expect(gridButton(after[0], '9')).toHaveAttribute('aria-pressed', 'false');
      expect(gridButton(after[1], '0')).toHaveAttribute('aria-pressed', 'false');
    });

    it('says the round is waiting rather than claiming it was saved', async () => {
      onlineManager.setOnline(false);
      renderView(inGameBundle());

      const grids = screen.getAllByRole('group');
      await userEvent.click(gridButton(grids[0], '9'));
      await userEvent.click(gridButton(grids[1], '0'));
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));

      await waitFor(() => expect(mockSubmitRound.mutate).toHaveBeenCalled());
      expect(screen.getByTestId('round-status')).toHaveTextContent(/no signal/i);
      expect(screen.queryByText(/round 2 saved/i)).not.toBeInTheDocument();
    });

    it('says it once, in the entry panel and not again below it', () => {
      onlineManager.setOnline(false);
      renderView(inGameBundle());

      expect(screen.getByTestId('round-status')).toHaveTextContent(/press save round anyway/i);
      expect(screen.queryByTestId('round-sync-status')).not.toBeInTheDocument();
    });

    // A watcher has no rounds to send, so "Rounds send when the signal is
    // back" is not for them.
    it('says nothing about sending rounds to a watcher', () => {
      onlineManager.setOnline(false);
      renderView(inGameBundle(), { canScore: false });

      expect(screen.queryByTestId('round-status')).not.toBeInTheDocument();
      expect(screen.queryByTestId('round-sync-status')).not.toBeInTheDocument();
      expect(screen.queryByText(/signal is back/i)).not.toBeInTheDocument();
    });

    it('leaves the panel usable while a round is parked', () => {
      onlineManager.setOnline(false);
      // What a held save looks like: pending, but going nowhere.
      mockSubmitRound.isPending = true;
      mockSubmitRound.isPaused = true;

      renderView(inGameBundle());

      // None of this may be frozen: the round is filed, and the next one has to
      // be enterable.
      const grids = screen.getAllByRole('group');
      expect(gridButton(grids[0], '7')).toBeEnabled();
      expect(gridButton(grids[1], '7')).toBeEnabled();
      expect(screen.getByRole('button', { name: /save round/i })).toHaveTextContent('Save Round');

      // Undo is the one exception, and used to be enabled here. A held round has
      // not reached the league, so an undo naming that game and round number
      // would remove whatever is at the slot instead — which can be the other
      // scorer's round. Entering the next round, which is what this test is
      // about, is unaffected.
      expect(screen.getByRole('button', { name: /undo/i })).toBeDisabled();
    });

    it('keeps the tapped round on the phone so a reload hands it back', async () => {
      onlineManager.setOnline(false);
      renderView(inGameBundle());

      const grids = screen.getAllByRole('group');
      await userEvent.click(gridButton(grids[0], '9'));
      await userEvent.click(gridButton(grids[1], '0'));
      await userEvent.click(screen.getByRole('button', { name: /save round/i }));

      await waitFor(() => expect(mockSubmitRound.mutate).toHaveBeenCalled());
      // Nothing has reached the league yet, so the copy stays — under the
      // round it was filed from, so the next round's taps cannot land on it.
      expect(localStorage.getItem('liveRoundDraft:v2:game-1:2')).not.toBeNull();
    });
  });

  it('keeps the tapped scores when the save fails so the scorer can retry', async () => {
    mockSubmitRound.mutateAsync.mockRejectedValue(new Error('Failed to fetch'));
    renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(mockSubmitRound.mutateAsync).toHaveBeenCalled());
    const after = screen.getAllByRole('group');
    expect(gridButton(after[0], '9')).toHaveAttribute('aria-pressed', 'true');
    expect(gridButton(after[1], '0')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /save round/i })).toBeEnabled();
  });

  it('clears the retained scores when the round advances under the scorer', async () => {
    mockSubmitRound.mutateAsync.mockRejectedValue(new Error('Failed to fetch'));
    const { rerender } = renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    // The save failed, so the scores are still on screen for a retry.
    await waitFor(() => expect(mockSubmitRound.mutateAsync).toHaveBeenCalled());
    expect(gridButton(screen.getAllByRole('group')[0], '9')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // The other scorer's round 2 arrives over realtime, so this screen is now
    // on round 3. The retained scores belong to round 2 and must not be reused.
    const advanced = makeBundle({
      games: [game()],
      rounds: [
        round(),
        round({ round_number: 2, team1_score: 4, team2_score: 1, net_points: 3, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    rerender(viewElement(advanced));

    const after = screen.getAllByRole('group');
    expect(gridButton(after[0], '9')).toHaveAttribute('aria-pressed', 'false');
    expect(gridButton(after[1], '0')).toHaveAttribute('aria-pressed', 'false');
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringMatching(/round number moved/i) })
    );
  });

  it('keeps the tapped scores when a game-winning round fails to save', async () => {
    // The save is still in flight while the optimistic round is on screen.
    mockSubmitRound.mutateAsync.mockReturnValue(new Promise(() => undefined));
    const atEighteen = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 18, team2_score: 0, net_points: 18, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    const { rerender } = renderView(atEighteen);

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '5'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    // useRoundMutations adds the optimistic round, taking the game to 23–0.
    // That is enough to win, so the game-won banner takes over the panel.
    const optimistic = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 18, team2_score: 0, net_points: 18, winner_team: 1 }),
        round({ round_number: 2, team1_score: 5, team2_score: 0, net_points: 5, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    mockSubmitRound.isPending = true;
    rerender(viewElement(optimistic));
    expect(screen.getByRole('button', { name: /end game 1/i })).toBeInTheDocument();

    // The save fails, so useRoundMutations rolls the optimistic round back.
    mockSubmitRound.isPending = false;
    rerender(viewElement(atEighteen));

    const after = screen.getAllByRole('group');
    expect(gridButton(after[0], '5')).toHaveAttribute('aria-pressed', 'true');
    expect(gridButton(after[1], '0')).toHaveAttribute('aria-pressed', 'true');
  });

  it('plays the round-saved sound once the round is confirmed saved', async () => {
    renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(mockPlayRoundSaved).toHaveBeenCalledTimes(1));
  });

  it('stays silent when the round fails to save', async () => {
    mockSubmitRound.mutateAsync.mockRejectedValue(new Error('Failed to fetch'));
    renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(mockSubmitRound.mutateAsync).toHaveBeenCalled());
    expect(mockPlayRoundSaved).not.toHaveBeenCalled();
  });

  it('stays silent when another scorer recorded the round first', async () => {
    mockSubmitRound.mutateAsync.mockRejectedValue(new DuplicateRoundError('game-1', 2));
    renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(mockSubmitRound.mutateAsync).toHaveBeenCalled());
    expect(mockPlayRoundSaved).not.toHaveBeenCalled();
  });

  it('shows the sound switch off and passes the scorer choice on', async () => {
    renderView(inGameBundle());

    const soundSwitch = screen.getByRole('switch', { name: /sound/i });
    expect(soundSwitch).not.toBeChecked();

    await userEvent.click(soundSwitch);

    expect(mockSetSoundEnabled).toHaveBeenCalledWith(true);
  });

  it('clears the tapped scores when another scorer recorded the round first', async () => {
    mockSubmitRound.mutateAsync.mockRejectedValue(new DuplicateRoundError('game-1', 2));
    renderView(inGameBundle());

    const grids = screen.getAllByRole('group');
    await userEvent.click(gridButton(grids[0], '9'));
    await userEvent.click(gridButton(grids[1], '0'));
    await userEvent.click(screen.getByRole('button', { name: /save round/i }));

    await waitFor(() => expect(screen.getByRole('button', { name: /save round/i })).toBeDisabled());
    const after = screen.getAllByRole('group');
    expect(gridButton(after[0], '9')).toHaveAttribute('aria-pressed', 'false');
  });

  it('confirms undo only for the latest round and sends the last round number', async () => {
    const bundle = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 8, team2_score: 5, net_points: 3, winner_team: 1 }),
        round({ round_number: 2, team1_score: 0, team2_score: 4, net_points: 4, winner_team: 2 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    await userEvent.click(screen.getByRole('button', { name: /undo last round/i }));

    expect(
      await screen.findByText(/This removes round 2 \(0–4\) from the game/iu)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/This removes round 1 \(8–5\) from the game/iu)
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Undo round' }));

    expect(mockUndoLastRound.mutate).toHaveBeenCalledWith({
      gameId: 'game-1',
      roundId: 'round-2-game-1',
      team1Score: 0,
      team2Score: 4,
      roundNumber: 2,
    });
  });

  it('hides all scoring controls from spectators', () => {
    renderView(inGameBundle(), { canScore: false });

    expect(screen.queryByRole('button', { name: /save round/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('team1-total')).toBeInTheDocument();
  });

  it('does NOT offer the banner at 21-20 (win by 2) — scoring continues', () => {
    const bundle = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 12, team2_score: 0, net_points: 12, winner_team: 1 }),
        round({ round_number: 2, team1_score: 9, team2_score: 0, net_points: 9, winner_team: 1 }),
        round({ round_number: 3, team1_score: 0, team2_score: 12, net_points: 12, winner_team: 2 }),
        round({ round_number: 4, team1_score: 0, team2_score: 8, net_points: 8, winner_team: 2 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    expect(screen.getByTestId('team1-total')).toHaveTextContent('21');
    expect(screen.getByTestId('team2-total')).toHaveTextContent('20');
    expect(screen.queryByRole('button', { name: /end game/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /save round/i })).toBeInTheDocument();
  });

  it('offers the banner at 22-20 (2-point lead past 21)', () => {
    const bundle = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 12, team2_score: 0, net_points: 12, winner_team: 1 }),
        round({ round_number: 2, team1_score: 9, team2_score: 0, net_points: 9, winner_team: 1 }),
        round({ round_number: 3, team1_score: 0, team2_score: 12, net_points: 12, winner_team: 2 }),
        round({ round_number: 4, team1_score: 0, team2_score: 8, net_points: 8, winner_team: 2 }),
        round({ round_number: 5, team1_score: 1, team2_score: 0, net_points: 1, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    expect(screen.getByText(/game 1: baggers won 22–20/iu)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /end game 1/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save round/i })).not.toBeInTheDocument();
  });

  it('offers the game-won banner once totals cross 21 with a 2-point lead', () => {
    const bundle = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 12, team2_score: 0, net_points: 12, winner_team: 1 }),
        round({ round_number: 2, team1_score: 9, team2_score: 0, net_points: 9, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    expect(screen.getByText(/game 1: baggers won 21–0/iu)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /end game 1/i })).toBeInTheDocument();
    expect(screen.getByText('Next, set up Game 2.')).toBeVisible();
    // No further round entry while the game is decided.
    expect(screen.queryByRole('button', { name: /save round/i })).not.toBeInTheDocument();
  });

  it.each([
    [true, 'Next, review and confirm the match result.'],
    [false, 'Next, an admin must confirm the match result.'],
  ] as const)('names the match decision after a second win (admin %s)', async (isAdmin, step) => {
    const bundle = makeBundle({
      games: [
        game({ status: 'completed', winner_team_id: 'team-2' }),
        game({ id: 'game-2', game_number: 2 }),
      ],
      rounds: [
        round({
          game_id: 'game-2',
          round_number: 1,
          team1_score: 0,
          team2_score: 12,
          net_points: 12,
          winner_team: 2,
        }),
        round({
          game_id: 'game-2',
          round_number: 2,
          team1_score: 0,
          team2_score: 9,
          net_points: 9,
          winner_team: 2,
        }),
      ],
      gamePlayers: gamePlayers('game-2'),
    });
    renderView(bundle, { isAdmin });
    expect(screen.getByText(step)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'End Game 2' }));
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(step);
  });

  it('confirms game completion through the dialog', async () => {
    const bundle = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 12, team2_score: 0, net_points: 12, winner_team: 1 }),
        round({ round_number: 2, team1_score: 9, team2_score: 0, net_points: 9, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    await userEvent.click(screen.getByRole('button', { name: /end game 1/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'End game' }));

    expect(mockConfirmGameComplete.mutate).toHaveBeenCalledWith({
      gameId: 'game-1',
      winnerTeamId: 'team-1',
      finalTotals: { team1: 21, team2: 0 },
      seenUpdatedAt: '2026-11-20T01:23:45.123456+00:00',
    });
  });

  // Ending a game sends the totals as they stand, and those totals fold in any
  // round still held for a missing signal. Sent later, they could file a score —
  // and a winner — the recorded rounds do not agree with, which then decides the
  // match. So the game waits for the signal instead.
  it('will not end the game with no signal', async () => {
    onlineManager.setOnline(false);
    const bundle = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 12, team2_score: 0, net_points: 12, winner_team: 1 }),
        round({ round_number: 2, team1_score: 9, team2_score: 0, net_points: 9, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    // The banner still names the winner; only the writing waits.
    expect(screen.getByText(/game 1: baggers won 21–0/iu)).toBeInTheDocument();
    expect(screen.getByText(/cannot be ended until it comes back/i)).toBeInTheDocument();

    const endGame = screen.getByRole('button', { name: /end game 1/i });
    expect(endGame).toBeDisabled();

    await userEvent.click(endGame);
    expect(screen.queryByRole('button', { name: 'End game' })).not.toBeInTheDocument();
    expect(mockConfirmGameComplete.mutate).not.toHaveBeenCalled();
  });

  // Reconnecting flips the signal back on the moment the browser says so, while
  // the round it held is still on its way and can still be refused. The totals
  // are not safe to write down until it has settled.
  it('will not end the game while the round it won on is still in flight', async () => {
    // What a held round looks like as it resumes: on its way, not parked.
    mockSubmitRound.isPending = true;
    mockSubmitRound.isPaused = false;

    const bundle = makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 12, team2_score: 0, net_points: 12, winner_team: 1 }),
        round({ round_number: 2, team1_score: 9, team2_score: 0, net_points: 9, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    expect(screen.getByText(/game 1: baggers won 21–0/iu)).toBeInTheDocument();
    expect(screen.getByText(/waiting for the last round to be filed/i)).toBeInTheDocument();

    const endGame = screen.getByRole('button', { name: /end game 1/i });
    expect(endGame).toBeDisabled();

    await userEvent.click(endGame);
    expect(mockConfirmGameComplete.mutate).not.toHaveBeenCalled();
  });

  // An undo names a game and a round number, not a row this scorer wrote. Sent
  // against a round that is not filed yet, it removes whatever is at that slot
  // — which can be the other scorer's round. So it waits, like ending a game.
  const oneRound = () =>
    makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 3, team2_score: 0, net_points: 3, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });

  const undoButton = () => screen.getByRole('button', { name: /undo last round/i });

  // A second phone updates the game while this scorer is reading the question.
  it.each([
    ['a fourth round arrives', true],
    ['the same score is re-entered at round 3', false],
    ['the displayed points change', true],
    ['the last round disappears', false],
    ['score access ends', false],
    ['the signal drops', true],
    ['the signal drops and immediately returns', false],
    ['a save starts', false],
  ] as const)('cancels Undo and requires a new decision when %s', async (change, isAdmin) => {
    const original = oneRound();
    original.rounds = [1, 2, 3].map((round_number) => round({ round_number }));
    const { rerender } = renderView(original, { isAdmin });
    await userEvent.click(undoButton());
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('round 3 (8–5)');

    const updated = { ...original, rounds: [...original.rounds] };
    if (change === 'a fourth round arrives') updated.rounds.push(round({ round_number: 4 }));
    if (change === 'the same score is re-entered at round 3') {
      updated.rounds[2] = round({ round_number: 3, id: 'replacement' });
    }
    if (change === 'the displayed points change') {
      updated.rounds[2] = round({ round_number: 3, team1_score: 7 });
    }
    if (change === 'the last round disappears') updated.rounds.pop();
    if (change === 'the signal drops') act(() => onlineManager.setOnline(false));
    if (change === 'the signal drops and immediately returns') {
      act(() => {
        onlineManager.setOnline(false);
        onlineManager.setOnline(true);
      });
    }
    if (change === 'a save starts') mockSubmitRound.isPending = true;
    rerender(viewElement(updated, { isAdmin, canScore: change !== 'score access ends' }));

    // Also try pressing the button if the dialog is still showing.
    const confirm = screen.queryByRole('button', { name: 'Undo round' });
    if (confirm) await userEvent.click(confirm);
    expect(mockUndoLastRound.mutate).not.toHaveBeenCalled();
    expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Undo canceled' }));
    act(() => onlineManager.setOnline(true));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('does not offer Undo for an optimistic row with no saved ID', () => {
    const bundle = oneRound();
    bundle.rounds[0].id = 'optimistic-game-1-1';
    renderView(bundle);
    expect(undoButton()).toBeDisabled();
  });

  it('will not undo a round with no signal', async () => {
    onlineManager.setOnline(false);
    renderView(oneRound());

    expect(undoButton()).toBeDisabled();

    await userEvent.click(undoButton());
    expect(mockUndoLastRound.mutate).not.toHaveBeenCalled();
  });

  it('will not undo while a round is still waiting to be filed', async () => {
    // A round held for a missing signal, now resuming: on its way, not parked.
    mockSubmitRound.isPending = true;
    mockSubmitRound.isPaused = false;
    renderView(oneRound());

    expect(undoButton()).toBeDisabled();

    await userEvent.click(undoButton());
    expect(mockUndoLastRound.mutate).not.toHaveBeenCalled();
  });

  it('undoes normally with a signal and nothing in flight', () => {
    renderView(oneRound());

    expect(undoButton()).toBeEnabled();
  });
});

describe('between games', () => {
  it('prefills the next game setup with the previous game players', () => {
    const bundle = makeBundle({
      games: [game({ status: 'completed', winner_team_id: 'team-1' })],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    expect(screen.getByText('Game 2 setup')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Doug & Bill' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sara & Anne' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reopen game 1/i })).toBeInTheDocument();
  });

  // B-17: reopening acts on a game the other team may have just won, and is
  // open to either team's scorer, so it must ask first — undoing a single
  // round, a far smaller change, always did.
  it('asks before reopening a game', async () => {
    const bundle = makeBundle({
      games: [game({ status: 'completed', winner_team_id: 'team-1' })],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    await userEvent.click(screen.getByRole('button', { name: /reopen game 1/i }));
    expect(mockReopenGame.mutate).not.toHaveBeenCalled();

    await userEvent.click(await screen.findByRole('button', { name: 'Reopen game' }));
    expect(mockReopenGame.mutate).toHaveBeenCalledWith('game-1');
  });

  it('reopens nothing when the confirmation is dismissed', async () => {
    const bundle = makeBundle({
      games: [game({ status: 'completed', winner_team_id: 'team-1' })],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    await userEvent.click(screen.getByRole('button', { name: /reopen game 1/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Keep game closed' }));

    expect(mockReopenGame.mutate).not.toHaveBeenCalled();
  });

  it('starts the next game with the chosen players', async () => {
    const bundle = makeBundle({
      games: [game({ status: 'completed', winner_team_id: 'team-1' })],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    await userEvent.click(screen.getByRole('button', { name: /start game 2/i }));

    expect(mockStartGame.mutate).toHaveBeenCalledWith({
      gameNumber: 2,
      team1Id: 'team-1',
      team2Id: 'team-2',
      team1PlayerIds: ['p1', 'p2'],
      team2PlayerIds: ['p3', 'p4'],
    });
  });

  it.each([
    ['Doug & Bill', 'Ken'],
    ['Sara & Anne', 'Rae'],
  ])('adds a player to the %s roster from the setup dialog', async (selectorLabel, newName) => {
    const bundle = makeBundle({
      games: [game({ status: 'completed', winner_team_id: 'team-1' })],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    await userEvent.click(screen.getByRole('button', { name: selectorLabel }));
    await userEvent.type(await screen.findByLabelText('New player name'), newName);
    await userEvent.click(screen.getByRole('button', { name: 'Add player' }));

    expect(mockAddPlayer.mutate).toHaveBeenCalledWith(newName);
  });

  // Three games played with no side on two wins means the stored scores are
  // wrong. Show the rounds and point at the fix instead of a blank panel.
  it('explains the match looks inconsistent when no next game is possible', () => {
    const bundle = makeBundle({
      games: [
        game({ status: 'completed', winner_team_id: 'team-1' }),
        game({ id: 'game-2', game_number: 2, status: 'completed', winner_team_id: 'team-2' }),
        game({ id: 'game-3', game_number: 3, status: 'completed', winner_team_id: null }),
      ],
      rounds: [round()],
      gamePlayers: gamePlayers('game-1'),
    });
    renderView(bundle);

    expect(screen.getByText(/games in this match look inconsistent/i)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: /round history/i })).toBeInTheDocument();
    expect(screen.queryByText(/setup$/)).not.toBeInTheDocument();
  });
});

describe('match decided (not yet official)', () => {
  const decidedBundle = () =>
    makeBundle({
      games: [
        game({ id: 'g1', game_number: 1, status: 'completed', winner_team_id: 'team-2' }),
        game({ id: 'g2', game_number: 2, status: 'completed', winner_team_id: 'team-2' }),
      ],
    });

  it('offers the finalize flow to an admin', async () => {
    renderView(decidedBundle(), { isAdmin: true });

    // The score sits in its own no-break span, so read the whole heading, not just its own text.
    const decided = screen.getByRole('heading', { name: /tossers wins the match/iu });
    expect(decided).toHaveTextContent(/tossers wins the match 2–0/iu);
    // jsdom does no layout, so this pins the class that keeps "0–2" from splitting ("0–" then "2").
    expect(within(decided).getByText('2–0')).toHaveClass('whitespace-nowrap');

    await userEvent.click(screen.getByRole('button', { name: /confirm official result/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Confirm result' }));

    expect(mockFinalize.mutate).toHaveBeenCalled();
  });

  it('does not finalize when the admin cancels the match-complete dialog', async () => {
    renderView(decidedBundle(), { isAdmin: true });

    await userEvent.click(screen.getByRole('button', { name: /confirm official result/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Not yet' }));

    expect(mockFinalize.mutate).not.toHaveBeenCalled();
  });

  it('surfaces a finalize error outside the closed match-complete dialog', async () => {
    mockFinalize.isError = true;
    mockFinalize.error = new BusinessLogicError('This match already has an official result.');

    renderView(decidedBundle(), { isAdmin: true });

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not confirm result');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'This match already has an official result.'
    );
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  // Doug, 2026-12-24: an admin confirms each live result before it counts.
  it('tells a team scorer that an admin must confirm, and gives no confirm button', () => {
    renderView(decidedBundle(), { canScore: true, isAdmin: false });

    expect(screen.getByText(/an admin must confirm this result/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /confirm official result/i })
    ).not.toBeInTheDocument();
    // The scorer keeps the way to correct the last game.
    expect(screen.getByRole('button', { name: /reopen game 2/i })).toBeInTheDocument();
  });

  it('spectators see the result but no finalize button', () => {
    renderView(decidedBundle(), { canScore: false });

    expect(screen.getByText(/tossers wins the match/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /confirm official result/i })
    ).not.toBeInTheDocument();
  });

  // B-17: reopen is rendered from two separate paths — between games, and here
  // once the match is decided. They were duplicated JSX before the prompt was
  // extracted, so this path needs its own proof that it asks and then acts.
  it('asks before reopening the last game of a decided match', async () => {
    renderView(decidedBundle());

    await userEvent.click(screen.getByRole('button', { name: /reopen game 2/i }));
    expect(mockReopenGame.mutate).not.toHaveBeenCalled();

    await userEvent.click(await screen.findByRole('button', { name: 'Reopen game' }));
    expect(mockReopenGame.mutate).toHaveBeenCalledWith('g2');
  });

  it('spectators cannot reopen a decided match', () => {
    renderView(decidedBundle(), { canScore: false });

    expect(screen.queryByRole('button', { name: /reopen game/i })).not.toBeInTheDocument();
  });
});

describe('completed match', () => {
  const completedBundle = () =>
    makeBundle({
      match: {
        ...baseMatch,
        iscompleted: true,
        winner_id: 'team-1',
        team1_game_wins: 2,
        team2_game_wins: 1,
      },
      games: [
        game({ id: 'g1', game_number: 1, status: 'completed', winner_team_id: 'team-1' }),
        game({ id: 'g2', game_number: 2, status: 'completed', winner_team_id: 'team-2' }),
        game({ id: 'g3', game_number: 3, status: 'completed', winner_team_id: 'team-1' }),
      ],
      rounds: [round()],
    });

  it('shows the official result and player stats', () => {
    renderView(completedBundle());

    expect(screen.getByText(/baggers wins the match/i)).toBeInTheDocument();
    // Header pips and the review card both show the official 2–1.
    expect(screen.getAllByText('2–1').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Player stats')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reopen match/i })).not.toBeInTheDocument();
  });

  it('lets an admin reopen the match after confirmation', async () => {
    renderView(completedBundle(), { isAdmin: true });

    await userEvent.click(screen.getByRole('button', { name: /reopen match/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reopen match' }));

    expect(mockReopen.mutate).toHaveBeenCalled();
  });
});

// ─── Ending a won game while a round is still unsettled ───────────────────────

describe('LiveMatchView — a won game and an unsettled round', () => {
  /**
   * Puts a round save in the mutation cache that never settles, as a save
   * parked offline and now resuming looks. Deliberately not done by flipping
   * `mockSubmitRound.isPending`: that is exactly the signal the panel used to
   * rely on, and it cannot express a save that is *not* this component's most
   * recent one.
   */
  const startNeverSettlingRoundSave = () => {
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: liveScoringKeys.submitRound('match-1'),
      // Carries the variables a real round save would. Nothing reads them —
      // the gate counts saves by key and status — but a mutation that takes
      // none has no argument to start it with.
      mutationFn: (_input: { gameId: string; roundNumber: number }) =>
        new Promise<void>(() => undefined),
    });
    // Starts it and leaves it pending: the mutationFn never settles. Nothing
    // to await — staying unfinished is the point.
    mutation.execute({ gameId: 'game-1', roundNumber: 3 });
  };

  afterEach(() => {
    queryClient.getMutationCache().clear();
  });

  const wonBundle = () =>
    makeBundle({
      games: [game()],
      rounds: [
        round({ round_number: 1, team1_score: 12, team2_score: 0, net_points: 12, winner_team: 1 }),
        round({ round_number: 2, team1_score: 9, team2_score: 0, net_points: 9, winner_team: 1 }),
      ],
      gamePlayers: gamePlayers('game-1'),
    });

  // The gap. submitRound.isPending reports only the latest save, and
  // pausedRounds only counts parked ones, so a round that was parked offline
  // and is now on its way is in neither — and the totals it could still take
  // back were writable as a final score.
  it('will not end the game while an earlier round save is still on its way', () => {
    startNeverSettlingRoundSave();
    // Not this component's latest mutation, and not parked: both of the old
    // signals read "nothing in flight".
    expect(mockSubmitRound.isPending).toBe(false);
    expect(mockSubmitRound.isPaused).toBe(false);

    renderView(wonBundle());

    expect(screen.getByText(/waiting for the last round to be filed/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /end game 1/i })).toBeDisabled();
    expect(mockConfirmGameComplete.mutate).not.toHaveBeenCalled();
  });

  // The dialog has no `open` prop, so it stays mounted across a change in the
  // blocked reason. Radix closes it on this action whatever the caller does
  // with the click, so an ungated confirm looked exactly like ending the game
  // and wrote nothing at all.
  it('refuses in the open dialog, visibly, when a round starts saving', async () => {
    renderView(wonBundle());

    await userEvent.click(screen.getByRole('button', { name: /end game 1/i }));
    const confirm = await screen.findByRole('button', { name: 'End game' });
    expect(confirm).toBeEnabled();

    // The signal drops while the dialog is open.
    onlineManager.setOnline(false);

    await waitFor(() => expect(confirm).toBeDisabled());
    expect(screen.getAllByText(/waiting for a signal/i).length).toBeGreaterThan(0);

    await userEvent.click(confirm);
    expect(mockConfirmGameComplete.mutate).not.toHaveBeenCalled();
  });

  it('still ends the game once nothing is in flight', async () => {
    renderView(wonBundle());

    await userEvent.click(screen.getByRole('button', { name: /end game 1/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'End game' }));

    expect(mockConfirmGameComplete.mutate).toHaveBeenCalledWith({
      gameId: 'game-1',
      winnerTeamId: 'team-1',
      finalTotals: { team1: 21, team2: 0 },
      seenUpdatedAt: '2026-11-20T01:23:45.123456+00:00',
    });
  });
});
