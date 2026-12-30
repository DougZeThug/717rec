import { act, fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match, TeamTimeslot } from '@/types';

import YourNight from '../YourNight';

const mockMembership = vi.hoisted(() => vi.fn());
const mockAuth = vi.hoisted(() => vi.fn());
const mockHeadToHead = vi.hoisted(() => vi.fn());

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => mockAuth() }));
vi.mock('@/hooks/useTeamMembership', () => ({ useTeamMembership: () => mockMembership() }));
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false, isLoading: false }),
}));
const liveProgress = vi.hoisted(() => ({
  byId: new Map<string, unknown>(),
  failed: false,
  isChecking: false,
  retry: vi.fn(),
}));

vi.mock('@/hooks/live-scoring/useLiveProgress', () => ({
  useLiveProgressCheck: (ids: string[]) => ({
    liveProgress: liveProgress.byId,
    failedCheck: liveProgress.failed ? { retry: liveProgress.retry, isRetrying: false } : null,
    isKnown: !liveProgress.failed && !liveProgress.isChecking,
    checkedIds: new Set(liveProgress.failed || liveProgress.isChecking ? [] : ids),
  }),
}));
const withGames = vi.hoisted(() => ({ ids: new Set<string>() }));
vi.mock('@/hooks/live-scoring/useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: () => ({ liveScoredIds: withGames.ids, isLoading: false }),
}));

const reportsInReview = vi.hoisted(() => ({ ids: new Set<string>() }));
vi.mock('@/hooks/useReportsInReview', () => ({
  useReportsInReview: () => reportsInReview.ids,
}));

vi.mock('@/hooks/useBatchHeadToHead', () => ({
  useBatchHeadToHead: () => ({ getHeadToHead: mockHeadToHead }),
}));

const MINE = 'team-mine';
const TONIGHT = '2026-12-17';
const LAST_WEEK = '2026-12-10';
const NEXT_WEEK = '2026-12-24';

const member = (overrides: Record<string, unknown> = {}) => {
  const membership = {
    team_id: MINE,
    is_approved: true,
    team: { id: MINE, name: 'Rail Riders', logoUrl: null, imageUrl: null },
    ...overrides,
  };
  return { membership, activeMembership: membership, isFetching: false };
};

/** A match of the member's team at `hour` PM in the league's zone (EST). */
const game = (
  id: string,
  opponent: string,
  hour: number,
  overrides: Partial<Match> = {},
  night = TONIGHT
) =>
  ({
    id,
    team1Id: `team-${opponent}`,
    team2Id: MINE,
    team1Details: { team_id: `team-${opponent}`, name: opponent },
    team2Details: { team_id: MINE, name: 'Rail Riders' },
    date: new Date(Date.parse(`${night}T17:00:00.000Z`) + hour * 3_600_000).toISOString(),
    iscompleted: false,
    ...overrides,
  }) as Match;

/** A match of two other teams. */
const otherGame = (night = TONIGHT): Match => ({
  ...game('other', 'Corn Stars', 7, {}, night),
  team2Id: 'team-x',
  team2Details: undefined,
});

const slot = (timeslot: string, team_id = MINE) =>
  ({ id: `${team_id} ${timeslot}`, timeslot, team_id }) as TeamTimeslot;

type NightProps = React.ComponentProps<typeof YourNight>;

const tree = (props: Partial<NightProps> = {}) => (
  <MemoryRouter>
    <YourNight
      nightKey={TONIGHT}
      outlook="toCome"
      matches={[]}
      matchesLoading={false}
      slots={[]}
      slotsLoading={false}
      {...props}
    />
  </MemoryRouter>
);
const renderNight = (props?: Partial<NightProps>) => render(tree(props));

const section = () => screen.queryByRole('heading', { name: 'Your night' });
const scoreLinks = () => screen.queryAllByRole('link', { name: /^Score / });

beforeEach(() => {
  // Thursday 17 Dec 2026, 7:45 PM in the league's zone: already Friday in UTC.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T00:45:00.000Z'));
  mockAuth.mockReturnValue({ user: { id: 'u1' }, authInitialized: true });
  mockMembership.mockReturnValue(member());
  mockHeadToHead.mockReturnValue(null);
  liveProgress.byId = new Map();
  liveProgress.failed = false;
  liveProgress.isChecking = false;
  withGames.ids = new Set();
  reportsInReview.ids = new Set();
});
afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

describe('YourNight', () => {
  it.each([
    ['a visitor', { membership: null, activeMembership: null, isFetching: false }],
    ['a member who waits for approval', member({ is_approved: false })],
  ])('draws nothing for %s, not even while the page loads', (_name, membership) => {
    mockMembership.mockReturnValue(membership);
    const { container, rerender } = renderNight({ matches: undefined, matchesLoading: true });
    expect(container).toBeEmptyDOMElement();

    rerender(tree({ matches: [game('m1', 'Bag Bandits', 7)] }));
    expect(container).toBeEmptyDOMElement();
  });

  it('lists the matches of the team on this night, by start time', () => {
    renderNight({
      matches: [
        game('late', 'Air Mail', 9),
        game('early', 'Bag Bandits', 7),
        otherGame(),
        game('next week', 'Drop Shots', 7, {}, NEXT_WEEK),
      ],
    });

    expect(section()).toBeInTheDocument();
    expect(screen.getByText('Rail Riders')).toBeInTheDocument();
    expect(scoreLinks().map((link) => link.getAttribute('aria-label'))).toEqual([
      'Score match, Rail Riders vs Bag Bandits',
      'Score match, Rail Riders vs Air Mail',
    ]);
    expect(screen.queryByText('Corn Stars')).not.toBeInTheDocument();
    expect(screen.queryByText('Drop Shots')).not.toBeInTheDocument();
  });

  it('colours the first match to score, and asks when two are in play', () => {
    const matches = [game('m1', 'Bag Bandits', 7), game('m2', 'Air Mail', 9)];
    const isMain = () =>
      screen
        .getAllByRole('link', { name: /^(Score|Resume)/ })
        .map((link) => link.classList.contains('bg-paper-orange'));
    const { rerender } = renderNight({ matches });
    expect(isMain()).toEqual([true, false]);

    const started = { isDecided: false, gameWins: {} };
    liveProgress.byId = new Map([
      ['m1', started],
      ['m2', started],
    ]);
    rerender(tree({ matches: [...matches] }));
    expect(isMain()).toEqual([false, false]);
    expect(screen.getByText(/being scored: Bag Bandits and Air Mail/)).toBeInTheDocument();
    liveProgress.byId = new Map();
  });

  it('shows the result from the member side, and follows a corrected score', () => {
    const played = (mine: number, theirs: number) =>
      game('m1', 'Bag Bandits', 7, {
        iscompleted: true,
        team1_game_wins: theirs,
        team2_game_wins: mine,
        winnerId: mine > theirs ? MINE : 'team-Bag Bandits',
      });
    const { rerender } = renderNight({ matches: [game('m1', 'Bag Bandits', 7)] });
    expect(scoreLinks()).toHaveLength(1);

    rerender(tree({ matches: [played(2, 1)] }));
    expect(screen.getByText('W 2–1')).toBeInTheDocument();
    expect(scoreLinks()).toHaveLength(0);

    rerender(tree({ matches: [played(0, 2)] }));
    expect(screen.getByText('L 0–2')).toBeInTheDocument();
  });

  it('opens the games of a final match that has them, as Home does', () => {
    const final = { iscompleted: true, team1_game_wins: 1, team2_game_wins: 2, winnerId: MINE };
    withGames.ids = new Set(['m1']);
    renderNight({
      matches: [game('m1', 'Bag Bandits', 7, final), game('m2', 'Air Mail', 8, final)],
    });

    expect(screen.getAllByText('W 2–1')).toHaveLength(2);
    const games = screen.getAllByRole('link', { name: /View games/ });
    expect(games).toHaveLength(1);
    expect(games[0]).toHaveAccessibleName(/View games, Rail Riders vs Bag Bandits$/);
    expect(games[0]).toHaveAttribute('href', '/matches/m1/live');
  });

  it('says live scores could not be checked, and names no next match', () => {
    liveProgress.failed = true;
    const matches = [game('m1', 'Bag Bandits', 7), game('m2', 'Air Mail', 9)];
    const { rerender } = renderNight({ matches });

    expect(screen.getByText(/Live scores couldn’t be checked/)).toBeInTheDocument();
    expect(screen.queryByText('Up next')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(liveProgress.retry).toHaveBeenCalledTimes(1);

    // A night still to come cannot hide a finished match.
    rerender(tree({ nightKey: NEXT_WEEK, matches: [game('m3', 'Drop Shots', 7, {}, NEXT_WEEK)] }));
    expect(screen.queryByText(/couldn’t be checked/)).not.toBeInTheDocument();
  });

  // Home calls these matches "Score owed". This page said "Up next" for them.
  describe('a night that is over, with a score missing', () => {
    // The 7:00 match is 16 hours old at 11:00 AM on Friday, the 9:00 one at 1:00 PM.
    const night = () => [game('early', 'Bag Bandits', 7), game('late', 'Air Mail', 9)];
    const at = (iso: string) => vi.setSystemTime(new Date(iso));
    const owedLines = () => screen.queryAllByText(/^Score owed/).map((line) => line.textContent);
    const report = (name: string) =>
      screen.queryByRole('button', { name: new RegExp(`^Report final score, .* vs ${name},`) });

    it.each([
      ['one minute before 16 hours', '2026-12-18T15:59:00.000Z', 'Bag Bandits', 0],
      ['at 16 hours', '2026-12-18T16:00:00.000Z', 'Air Mail', 1],
      ['one minute after 16 hours', '2026-12-18T16:01:00.000Z', 'Air Mail', 1],
    ])('%s', (_name, now, next, owed) => {
      at(now);
      renderNight({ matches: night() });

      expect(screen.getAllByText('Up next', { exact: false })).toHaveLength(1);
      expect(screen.getByRole('link', { name: `Score match, Rail Riders vs ${next}` })).toHaveClass(
        'bg-paper-orange'
      );
      expect(owedLines()).toHaveLength(owed);
      expect(report('Bag Bandits') !== null).toBe(owed === 1);
    });

    it('says what Home says a week later: two scores owed, and no match is next', () => {
      at('2026-12-24T17:00:00.000Z');
      renderNight({ matches: night() });

      expect(screen.queryByText('Up next', { exact: false })).not.toBeInTheDocument();
      expect(owedLines()).toEqual([
        'Score owed · Thu 12.17Thursday, December 17, 2026 vs Bag Bandits',
        'Score owed · Thu 12.17Thursday, December 17, 2026 vs Air Mail',
      ]);
      expect(report('Bag Bandits')).toBeInTheDocument();
      expect(report('Air Mail')).toBeInTheDocument();
    });

    it('moves the match over while the page stays open', () => {
      vi.useFakeTimers();
      at('2026-12-18T15:59:00.000Z');
      renderNight({ matches: night() });
      expect(owedLines()).toHaveLength(0);
      act(() => void vi.advanceTimersByTime(61_000));
      expect(owedLines()).toHaveLength(1);
    });

    it('keeps a sent report, a live match, a decided one and a final apart', () => {
      at('2026-12-24T17:00:00.000Z');
      reportsInReview.ids = new Set(['sent']);
      liveProgress.byId = new Map<string, unknown>([
        ['live', { isDecided: false, gameWins: { [MINE]: 1 } }],
        ['decided', { isDecided: true, gameWins: { [MINE]: 2, 'team-Drop Shots': 1 } }],
      ]);
      renderNight({
        matches: [
          game('sent', 'Bag Bandits', 6),
          game('live', 'Air Mail', 7),
          game('decided', 'Drop Shots', 8),
          game('final', 'Corn Stars', 9, { iscompleted: true, winnerId: MINE }),
        ],
      });

      expect(screen.getByText(/^Sent for review/)).toHaveTextContent('vs Bag Bandits');
      expect(screen.getByText(/^Score owed/)).toHaveTextContent('vs Air Mail');
      expect(screen.getByRole('link', { name: /^Resume live, .* vs Air Mail,/ })).toBeVisible();
      expect(screen.getByText(/^2–1 · Awaiting confirmation/)).toHaveTextContent('vs Drop Shots');
      expect(screen.getByRole('link', { name: /^View games, .* vs Drop Shots,/ })).toBeVisible();
      expect(report('Drop Shots')).not.toBeInTheDocument();
      expect(screen.getByText('Final')).toBeInTheDocument();
      expect(screen.queryByText('Up next', { exact: false })).not.toBeInTheDocument();
    });

    it('holds the place of the report button until the live scores answer', () => {
      at('2026-12-24T17:00:00.000Z');
      reportsInReview.ids = new Set(['early']);
      liveProgress.isChecking = true;
      const { rerender } = renderNight({ matches: night() });
      expect(report('Air Mail')).toHaveClass('invisible');
      // A correction of a sent report does not wait: the reader's own report stands.
      expect(screen.getByRole('button', { name: /^Send correction/ })).not.toHaveClass('invisible');

      liveProgress.isChecking = false;
      rerender(tree({ matches: night() }));
      expect(report('Air Mail')).not.toHaveClass('invisible');
    });

    it('puts a live match of the night before one that nobody started', () => {
      at('2026-12-18T16:00:00.000Z');
      const started = { isDecided: false, gameWins: {} };
      liveProgress.byId = new Map([['early', started]]);
      const { rerender } = renderNight({ matches: night() });
      expect(screen.queryByText('Up next', { exact: false })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /^Score match/ })).not.toHaveClass('bg-paper-orange');

      liveProgress.byId = new Map([
        ['early', started],
        ['late', started],
      ]);
      rerender(tree({ matches: night() }));
      expect(screen.getByText(/being scored: Bag Bandits and Air Mail/)).toBeInTheDocument();
    });

    it('asks for no report while the live scores could not be read', () => {
      at('2026-12-24T17:00:00.000Z');
      liveProgress.failed = true;
      renderNight({ matches: night() });
      expect(screen.getAllByText(/^Not checked/)).toHaveLength(2);
      expect(screen.queryByRole('button', { name: /^Report/ })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(liveProgress.retry).toHaveBeenCalledTimes(1);
    });
  });

  // The same words as on Home, from the same component.
  it('says who gives out the boards while a match is still to play', () => {
    const matches = [game('m1', 'Bag Bandits', 7), game('m2', 'Air Mail', 9)];
    const { rerender, unmount } = renderNight({ matches });
    expect(screen.getByText('Board:').parentElement).toHaveTextContent(
      'Board: the league tells you at Marion Court.'
    );

    rerender(tree({ matches: matches.map((m) => ({ ...m, iscompleted: true, winnerId: MINE })) }));
    expect(screen.queryByText('Board:')).not.toBeInTheDocument();

    // A week later the unscored matches are owed a score, not a board.
    unmount();
    vi.setSystemTime(new Date('2026-12-24T17:00:00.000Z'));
    renderNight({ matches });
    expect(screen.getAllByText(/^Score owed/)).toHaveLength(2);
    expect(screen.queryByText('Board:')).not.toBeInTheDocument();
  });

  it('says a match is called off, and never offers to score it', () => {
    renderNight({
      matches: [
        game('m1', 'Bag Bandits', 7, { status: 'canceled' }),
        game('m2', 'Air Mail', 8, { status: 'postponed' }),
      ],
    });

    expect(screen.getByText('Canceled')).toBeInTheDocument();
    expect(screen.getByText('Postponed')).toBeInTheDocument();
    expect(scoreLinks()).toHaveLength(0);
  });

  it('adds the series line when it is there, and does not wait for it', () => {
    const matches = [game('m1', 'Bag Bandits', 7)];
    const { rerender } = renderNight({ matches });
    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();

    mockHeadToHead.mockReturnValue({ team1Wins: 3, team2Wins: 1 });
    rerender(tree({ matches: [...matches] }));

    expect(screen.getByText(/3.1/)).toBeInTheDocument();
  });

  describe('with no match row for the team', () => {
    const line = () => within(section()?.closest('section') as HTMLElement).queryByText(/\.$/);

    // A back-to-back team has two rows; the Timeslots tab shows the first only.
    it('names every slot, in time order', () => {
      renderNight({
        nightKey: NEXT_WEEK,
        slots: [slot('10:00 PM'), slot('9:30 PM'), slot('7:00 PM', 'team-x')],
      });

      expect(line()).toHaveTextContent('Your slots: 9:30 PM, 10:00 PM. Opponent not posted yet.');
    });

    it('says one slot in the singular', () => {
      renderNight({ slots: [slot('6:30 PM')] });

      expect(line()).toHaveTextContent('Your slot: 6:30 PM. Opponent not posted yet.');
    });

    it('says bye for a bye', () => {
      renderNight({ slots: [slot('BYE'), slot('7:00 PM', 'team-x')] });

      expect(line()).toHaveTextContent('Bye this week.');
    });

    // A playoff night: the opponent is in the bracket, not "not posted yet".
    it('sends the member to the Playoffs page for the opponent in the playoffs', () => {
      renderNight({ outlook: 'bracket', slots: [slot('6:30 PM')] });

      expect(line()).toHaveTextContent(
        'Your slot: 6:30 PM. See the Playoffs page for your opponent.'
      );
    });

    it.each(['notHere', 'unknown'] as const)('names the times only when it is %s', (outlook) => {
      renderNight({ outlook, slots: [slot('6:30 PM'), slot('7:00 PM')] });

      expect(line()).toHaveTextContent(/^Your slots: 6:30 PM, 7:00 PM\.$/u);
    });

    it.each(['bracket', 'notHere', 'unknown'] as const)(
      'says bye, but never that a team without a slot has no match (%s)',
      (outlook) => {
        const others = [slot('7:00 PM', 'team-x')];
        const { container, rerender } = renderNight({ outlook, slots: others });
        expect(container).toBeEmptyDOMElement();

        rerender(tree({ outlook, slots: [...others, slot('BYE')] }));
        expect(line()).toHaveTextContent('Bye this week.');
      }
    );

    it.each([
      ['others have slots', { slots: [slot('7:00 PM', 'team-x')] }],
      ['others have matches', { matches: [otherGame()] }],
      [
        'others played on a past night',
        { nightKey: LAST_WEEK, matches: [otherGame(LAST_WEEK)], slots: [slot('6:30 PM')] },
      ],
    ])('says there is no match when %s', (_name, props) => {
      renderNight(props);

      expect(line()).toHaveTextContent('No match this night.');
    });

    it.each([
      ['a day with nothing on it', { nightKey: '2026-12-31' }],
      ['a past night with slots only', { nightKey: LAST_WEEK, slots: [slot('6:30 PM')] }],
      ['matches that did not load', { matches: undefined }],
      ['slots that did not load', { slotsFailed: true, matches: [otherGame()] }],
    ])('draws nothing for %s', (_name, props) => {
      expect(renderNight(props).container).toBeEmptyDOMElement();
    });
  });

  it('still lists the matches when the slots did not load', () => {
    renderNight({ slotsFailed: true, matches: [game('m1', 'Bag Bandits', 7)] });

    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
  });

  // The member's page must not jump when the parts arrive one by one.
  describe('while something loads', () => {
    const isHolding = () => section() !== null && screen.queryByText('Rail Riders') === null;

    it('holds its place for the membership, the matches and the slots', () => {
      mockMembership.mockReturnValue({ activeMembership: null, isFetching: true });
      const { rerender } = renderNight({ matches: undefined, matchesLoading: true });
      expect(isHolding()).toBe(true);

      mockMembership.mockReturnValue(member());
      rerender(tree({ matches: undefined, matchesLoading: true }));
      expect(isHolding()).toBe(true);

      rerender(tree({ slotsLoading: true }));
      expect(isHolding()).toBe(true);
    });

    it('holds the place of the board line, but not on a past night', () => {
      const { rerender } = renderNight({ matches: undefined, matchesLoading: true });
      expect(screen.getByText('Board:').parentElement).toHaveClass('invisible');

      rerender(tree({ nightKey: LAST_WEEK, matches: undefined, matchesLoading: true }));
      expect(isHolding()).toBe(true);
      expect(screen.queryByText('Board:')).not.toBeInTheDocument();
    });

    // A saved sign-in takes a moment to restore: until then there is no user.
    it('holds its place from the first paint while a saved sign-in is restored', () => {
      const noTeam = { activeMembership: null, isFetching: false };
      mockAuth.mockReturnValue({ user: null, authInitialized: false });
      mockMembership.mockReturnValue(noTeam);
      const { container, unmount } = renderNight();
      expect(container).toBeEmptyDOMElement();
      unmount();

      localStorage.setItem('sb-wcitdamvochthvxvtxyb-auth-token', '{}');
      const { container: held, rerender } = renderNight();
      expect(isHolding()).toBe(true);

      // The sign-in had expired: a visitor after all.
      mockAuth.mockReturnValue({ user: null, authInitialized: true });
      rerender(tree());
      expect(held).toBeEmptyDOMElement();
    });

    it('does not wait for the slots when the team has a match, or the night is over', () => {
      const { unmount } = renderNight({
        matches: [game('m1', 'Bag Bandits', 7)],
        slotsLoading: true,
      });
      expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
      unmount();

      renderNight({ nightKey: LAST_WEEK, matches: [otherGame(LAST_WEEK)], slotsLoading: true });
      expect(screen.getByText('No match this night.')).toBeInTheDocument();
    });
  });
});
