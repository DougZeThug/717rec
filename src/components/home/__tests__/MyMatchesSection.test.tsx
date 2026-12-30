import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import type { MatchWithOpponent, TeamInfo } from '../myMatchesTypes';

// Stub the row so its own data hooks are never pulled into this render. It
// prints the series line it is handed, so the card's choice can be read.
vi.mock('../MyMatchRow', () => ({
  MatchRow: ({
    matchInfo,
    seriesLine,
    focus,
    hasGames,
  }: {
    matchInfo: MatchWithOpponent;
    seriesLine?: { printed: string } | null;
    focus?: { primaryId: string | null };
    hasGames?: boolean;
  }) => (
    <div
      data-testid="match-row"
      data-primary={focus?.primaryId === matchInfo.match.id}
      data-games={hasGames}
    >
      {matchInfo.opponent.name}
      {seriesLine && <span data-testid="series">{seriesLine.printed}</span>}
    </div>
  ),
}));

// The card's one batched head-to-head read. Records the pairs it asks for.
const mockUseBatchHeadToHead = vi.hoisted(() =>
  vi.fn((_pairs: unknown[], _enabled: boolean) => ({
    getHeadToHead: (_a: string, _b: string): unknown => null,
  }))
);

vi.mock('@/hooks/useBatchHeadToHead', () => ({
  useBatchHeadToHead: mockUseBatchHeadToHead,
}));

const mockUseCanScoreMatch = vi.hoisted(() => vi.fn(() => ({ canScore: true })));

vi.mock('@/hooks/live-scoring/useCanScoreMatch', () => ({
  useCanScoreMatch: mockUseCanScoreMatch,
}));

const liveProgress = vi.hoisted(() => ({ byId: new Map<string, unknown>() }));

vi.mock('@/hooks/live-scoring/useLiveProgress', () => ({
  useLiveProgressCheck: (ids: string[]) => ({
    liveProgress: liveProgress.byId,
    failedCheck: null,
    checkedIds: new Set(ids),
    isKnown: true,
  }),
}));
const mockLiveScoredIds = vi.hoisted(() => vi.fn((_ids: string[]) => new Set<string>()));

vi.mock('@/hooks/live-scoring/useLiveScoredMatchIds', () => ({
  useLiveScoredMatchIds: (ids: string[]) => ({ liveScoredIds: mockLiveScoredIds(ids) }),
}));

const reportsInReview = vi.hoisted(() => ({ ids: new Set<string>() }));

vi.mock('@/hooks/useReportsInReview', () => ({
  useReportsInReview: () => reportsInReview.ids,
}));

import MyMatchesSection, { OffSeasonCareerLine } from '../MyMatchesSection';

const myTeam: TeamInfo = { id: 'team-1', name: 'Three Amigos', logoUrl: null };

// The label row, the rows and the Score owed line all print league time
// (America/New_York). Run as a player in the league's zone on any test
// machine; the zone cases below run away from it. Node reads process.env.TZ
// again whenever it changes.
const originalTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'America/New_York';
});
afterAll(() => {
  process.env.TZ = originalTz;
});

// Fixed instants, so the league night (America/New_York) is the same on any
// test machine. December is EST, UTC-5: 7 PM Thu 17 Dec 2026 league time.
const THURSDAY_7PM = '2026-12-18T00:00:00.000Z';
// Noon league time on Thu 17 and Tue 15 Dec 2026, for the fake clock.
const THURSDAY_NOON = new Date('2026-12-17T17:00:00.000Z');
const TUESDAY_NOON = new Date('2026-12-15T17:00:00.000Z');

const matchInfo: MatchWithOpponent = {
  match: { id: 'match-9', team1Id: 'team-1', team2Id: 'team-2', date: THURSDAY_7PM } as Match,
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

// Last Thursday's match, still unscored. 7 PM on Thu 10 Dec 2026, league time.
const owedMatch: MatchWithOpponent = {
  match: {
    id: 'match-owed',
    team1Id: 'team-1',
    team2Id: 'team-3',
    date: '2026-12-11T00:00:00.000Z',
    iscompleted: false,
  } as Match,
  opponent: { id: 'team-3', name: 'Corn Stars', logoUrl: null },
  weekNumber: 3,
};

/** The label-row cell between the title and the Schedule link. */
const nightLabel = () => screen.getByRole('heading', { name: /Your matches/ }).nextElementSibling;

const scheduleAction = () => screen.getByRole('link', { name: 'Schedule' });

describe('MyMatchesSection label row', () => {
  beforeEach(() => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('names tonight when the night is today in league time', () => {
    vi.setSystemTime(THURSDAY_NOON);
    renderSection();

    expect(screen.getByRole('heading', { name: /Your matches/ })).toBeInTheDocument();
    expect(nightLabel()).toHaveTextContent('Tonight · Thu 12.17');
    // Full ink, not dimmed: the night is the point of the row. A lighter
    // weight than the title keeps the order.
    expect(nightLabel()).not.toHaveClass('opacity-70');
    expect(nightLabel()).toHaveClass('font-normal');
    // Screen readers hear the day in words, not "12.17".
    expect(screen.getByText('Thursday, December 17')).toHaveClass('sr-only');
  });

  it('prints just the day for a night that is not today', () => {
    vi.setSystemTime(TUESDAY_NOON);
    renderSection();

    expect(nightLabel()).toHaveTextContent(/^Thu 12\.17/);
    expect(nightLabel()).not.toHaveTextContent('Tonight');
  });

  it('says "Last played" on the last-night fallback', () => {
    vi.setSystemTime(TUESDAY_NOON);
    renderSection([{ ...owedMatch, match: { ...owedMatch.match, iscompleted: true } }], true);

    expect(nightLabel()).toHaveTextContent(/^Last played · 12\.10/);
  });

  it('links to that night on the schedule', () => {
    vi.setSystemTime(THURSDAY_NOON);
    renderSection();

    expect(scheduleAction()).toHaveAttribute('href', '/schedule?date=2026-12-17');
  });

  // Open matches with no date yet still get a card.
  it('says "Date TBD" and links the whole schedule for a night with no date', () => {
    renderSection([{ ...matchInfo, match: { ...matchInfo.match, date: undefined } as Match }]);

    expect(nightLabel()).toHaveTextContent('Date TBD');
    expect(scheduleAction()).toHaveAttribute('href', '/schedule');
  });

  it('keeps the old "Your Next Match" headings and the "See full schedule" link out', () => {
    vi.setSystemTime(THURSDAY_NOON);
    renderSection([matchInfo, { ...matchInfo, match: { ...matchInfo.match, id: 'm-2' } }]);

    expect(screen.queryByText(/Your Next Match/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See full schedule' })).not.toBeInTheDocument();
  });
});

// A finished night held for its results window (pickMyMatchCard).
describe('MyMatchesSection finished night', () => {
  const FRIDAY_9AM = new Date('2026-12-18T14:00:00.000Z');
  const finalRow = (id: string, winnerId: string | null, games: [number, number]) => ({
    ...matchInfo,
    match: {
      ...matchInfo.match,
      id,
      iscompleted: true,
      winnerId,
      team1_game_wins: games[0],
      team2_game_wins: games[1],
    } as Match,
  });
  const nextRow: MatchWithOpponent = {
    ...matchInfo,
    match: { ...matchInfo.match, id: 'm-next', date: '2026-12-25T00:00:00.000Z' } as Match,
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FRIDAY_9AM);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const renderFinished = (rows: MatchWithOpponent[], next: MatchWithOpponent[] = [nextRow]) =>
    render(
      <MemoryRouter>
        <MyMatchesSection
          matches={rows}
          myTeam={myTeam}
          isPreviousMatches={false}
          isFinishedNight
          nextMatches={next}
        />
      </MemoryRouter>
    );

  it("prints the night's record after the day, and says it in words", () => {
    renderFinished([finalRow('m-1', 'team-1', [2, 1]), finalRow('m-2', 'team-2', [1, 2])]);

    // The printed day, its spoken form for screen readers, then the record.
    expect(nightLabel()).toHaveTextContent(/^Thu 12\.17Thursday, December 17 · 1-1/u);
    expect(screen.getByText('night record 1 win, 1 loss')).toHaveClass('sr-only');
    expect(screen.getAllByTestId('match-row')).toHaveLength(2);
  });

  it('prints a tie as the third number', () => {
    renderFinished([finalRow('m-1', 'team-1', [2, 0]), finalRow('m-2', null, [1, 1])]);

    expect(nightLabel()).toHaveTextContent(/^Thu 12\.17Thursday, December 17 · 1-0-1/u);
  });

  it('adds one Next line to the next night on the schedule', () => {
    renderFinished([finalRow('m-1', 'team-1', [2, 1])]);

    const next = screen.getByRole('link', { name: 'Next · Thursday, December 24' });
    expect(next).toHaveTextContent(/^Next · Thu 12\.24/u);
    expect(next).toHaveAttribute('href', '/schedule?date=2026-12-24');
    expect(screen.getAllByRole('link', { name: /^Next/ })).toHaveLength(1);
    // The label row still opens the finished night.
    expect(scheduleAction()).toHaveAttribute('href', '/schedule?date=2026-12-17');
  });

  it('points the Next line at the whole schedule when the next match has no date yet', () => {
    const undated = { ...nextRow, match: { ...nextRow.match, date: undefined } as Match };
    renderFinished([finalRow('m-1', 'team-1', [2, 1])], [undated]);

    const next = screen.getByRole('link', { name: /^Next/ });
    expect(next).toHaveTextContent(/^Next · Date TBD/u);
    expect(next).toHaveAttribute('href', '/schedule');
  });

  it('draws no Next line when no next night is posted', () => {
    renderFinished([finalRow('m-1', 'team-1', [2, 1])], []);

    expect(screen.queryByRole('link', { name: /^Next/ })).not.toBeInTheDocument();
  });

  it('keeps the plain label when the night is not held', () => {
    renderSection([finalRow('m-1', 'team-1', [2, 1]), { ...nextRow }]);

    expect(nightLabel()).not.toHaveTextContent('1-0');
    expect(screen.queryByRole('link', { name: /^Next/ })).not.toBeInTheDocument();
  });
});

describe('MyMatchesSection rows', () => {
  beforeEach(() => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
  });

  it('draws one row per match', () => {
    renderSection([matchInfo, { ...matchInfo, match: { ...matchInfo.match, id: 'm-2' } }]);

    expect(screen.getAllByTestId('match-row')).toHaveLength(2);
  });

  // jsdom does no layout, so this pins the classes.
  it('sets two or more rows in two columns from 768px', () => {
    renderSection([matchInfo, { ...matchInfo, match: { ...matchInfo.match, id: 'm-2' } }]);

    expect(screen.getAllByTestId('match-row')[0].parentElement).toHaveClass(
      'grid-cols-1',
      'md:grid-cols-2'
    );
  });

  it('keeps a single row in one column', () => {
    renderSection();

    expect(screen.getByTestId('match-row').parentElement).not.toHaveClass('md:grid-cols-2');
  });

  it('renders nothing with no matches', () => {
    const { container } = renderSection([]);

    expect(container).toBeEmptyDOMElement();
  });
});

// League night has no check-in, and the app stores no board: the league tells
// each team its board during the night (Doug, 2026-12-29).
describe('MyMatchesSection board line', () => {
  const boardLines = () =>
    screen.queryAllByText('Board:').map((label) => label.parentElement?.textContent);
  const second = (overrides: Partial<Match>): MatchWithOpponent => ({
    ...matchInfo,
    match: { ...matchInfo.match, id: 'm-2', ...overrides },
  });
  const final = { iscompleted: true, winnerId: 'team-1' };

  it('says once who gives out the boards, for the whole night', () => {
    renderSection([matchInfo, second({})]);

    expect(boardLines()).toEqual(['Board: the league tells you at Marion Court.']);
  });

  it('stays between two matches: the second board is still to come', () => {
    renderSection([{ ...matchInfo, match: { ...matchInfo.match, ...final } }, second({})]);

    expect(boardLines()).toHaveLength(1);
  });

  it('goes when no match is left to play', () => {
    renderSection([
      { ...matchInfo, match: { ...matchInfo.match, ...final } },
      second({ status: 'canceled' }),
    ]);

    expect(boardLines()).toHaveLength(0);
  });

  it('goes when the games are over and only an admin is awaited', () => {
    liveProgress.byId = new Map([['match-9', { isDecided: true, gameWins: { 'team-1': 2 } }]]);
    const { unmount } = renderSection([matchInfo, second({})]);
    expect(boardLines()).toHaveLength(1);
    unmount();

    renderSection([matchInfo]);
    expect(boardLines()).toHaveLength(0);
    liveProgress.byId = new Map();
  });

  it('is not said for a score that is owed: that night is over', () => {
    renderSection([], false, [owedMatch]);

    expect(boardLines()).toHaveLength(0);
  });
});

describe('MyMatchesSection Score owed line', () => {
  beforeEach(() => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
  });

  afterEach(() => {
    reportsInReview.ids = new Set();
    liveProgress.byId = new Map();
  });

  const decided = { isDecided: true, gameWins: { 'team-3': 2 } };

  it('says a decided match waits for confirmation, with its games and no report', () => {
    liveProgress.byId = new Map([['match-owed', decided]]);
    renderSection([matchInfo], false, [owedMatch]);

    // Our games first: Three Amigos lost this one.
    expect(screen.getByText(/Awaiting confirmation/)).toHaveTextContent(
      '0–2 · Awaiting confirmation · Thu 12.10Thursday, December 10, 2026 vs Corn Stars'
    );
    expect(screen.queryByText(/Score owed/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Report final/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^View games, Three Amigos/ })).toHaveAttribute(
      'href',
      '/matches/match-owed/live'
    );
  });

  it('resumes a started match, and still takes a final report', () => {
    liveProgress.byId = new Map([['match-owed', { isDecided: false, gameWins: { 'team-1': 1 } }]]);
    renderSection([matchInfo], false, [owedMatch]);

    expect(screen.getByText(/Score owed/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Resume live, / })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Report final score, / })).toBeInTheDocument();
  });

  // One filled button at a time: Resume, while a match of the night is live.
  it('makes the old report an outline only while a match of the night is being scored', () => {
    const report = () => screen.getByRole('button', { name: /^Report final score, / });
    const { unmount } = renderSection([matchInfo], false, [owedMatch]);
    expect(report()).toHaveClass('bg-paper-orange');
    unmount();

    liveProgress.byId = new Map([[matchInfo.match.id, { isDecided: false, gameWins: {} }]]);
    renderSection([matchInfo], false, [owedMatch]);
    expect(report()).not.toHaveClass('bg-paper-orange');
  });

  it('keeps "Sent for review" and the correction when the reader also sent a report', () => {
    liveProgress.byId = new Map([['match-owed', decided]]);
    reportsInReview.ids = new Set(['match-owed']);
    renderSection([matchInfo], false, [owedMatch]);

    expect(screen.getByText(/Sent for review/)).toBeInTheDocument();
    expect(screen.queryByText(/Awaiting confirmation/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Send correction, / })).toBeInTheDocument();
  });

  it("offers last week's unscored match the report form and live scoring, under the rows", () => {
    renderSection([matchInfo], false, [owedMatch]);

    expect(screen.getByText(/Score owed/)).toHaveTextContent(
      'Score owed · Thu 12.10Thursday, December 10, 2026 vs Corn Stars'
    );
    const which = 'Three Amigos vs Corn Stars, Thursday, December 10, 2026';
    const report = screen.getByRole('button', { name: `Report final score, ${which}` });
    expect(report).toHaveTextContent('Report final');
    const link = screen.getByRole('link', { name: `Live scoring, ${which}` });
    expect(link).toHaveTextContent('Live scoring');
    expect(link).toHaveAttribute('href', '/matches/match-owed/live');
    // jsdom does no layout, so this pins the classes: 44px tap areas, and only
    // the report is a filled button.
    expect(link).toHaveClass('min-h-11');
    expect(report).toHaveClass('min-h-[44px]', 'bg-paper-orange');
    // The orange left edge marks the line. The sentence is readable mixed
    // case at 13px; only the actions keep the mono caps of a control.
    const line = link.parentElement?.parentElement;
    expect(line).toHaveClass('flex-wrap', 'border-l-4', 'border-l-paper-orange', 'text-[13px]');
    expect(line).not.toHaveClass('paper-mono');
    expect(screen.getByText(/Score owed/)).not.toHaveClass('paper-mono', 'uppercase');
    expect(link).toHaveClass('paper-mono', 'text-xs');

    // Below the rows.
    const row = screen.getByTestId('match-row');
    expect(row.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says a match with a sent report waits for review, and keeps both actions', () => {
    reportsInReview.ids = new Set(['match-owed']);
    renderSection([matchInfo], false, [owedMatch]);

    expect(screen.queryByText(/Score owed/)).not.toBeInTheDocument();
    expect(screen.getByText(/^Sent for review/)).toHaveTextContent(/ vs Corn Stars$/);
    const correct = screen.getByRole('button', {
      name: /^Send correction, Three Amigos vs Corn Stars, /,
    });
    expect(correct).toHaveTextContent('Send correction');
    // Nothing is owed any more, so it is no longer the loud button.
    expect(correct).not.toHaveClass('bg-paper-orange');
    expect(screen.getByRole('link', { name: /^Live scoring, / })).toBeInTheDocument();
  });

  it('hides the line from someone who may not score the match', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: false });
    renderSection([matchInfo], false, [owedMatch]);

    expect(screen.queryByText(/Score owed/)).not.toBeInTheDocument();
    expect(screen.getByTestId('match-row')).toBeInTheDocument();
  });

  it('shows the frame for an owed score alone, with no rows and no night', () => {
    renderSection([], false, [owedMatch]);

    expect(screen.getByText(/Score owed/)).toBeInTheDocument();
    expect(screen.queryByTestId('match-row')).not.toBeInTheDocument();
    const heading = screen.getByRole('heading', { name: /Your matches/ });
    // Straight from the title to the Schedule link: no night cell.
    expect(heading.nextElementSibling).toBe(scheduleAction());
    expect(scheduleAction()).toHaveAttribute('href', '/schedule');
  });

  it('shows the owed line under a last-night fallback card too', () => {
    renderSection([{ ...matchInfo, match: { ...matchInfo.match, iscompleted: true } }], true, [
      owedMatch,
    ]);

    expect(nightLabel()).toHaveTextContent(/^Last played/);
    expect(
      screen.getByRole('button', { name: /^Report final score, Three Amigos vs Corn Stars/ })
    ).toBeInTheDocument();
  });
});

// A 9 PM Thursday game is stored as 02:00 UTC on Friday. Away from Eastern the
// card still names Thursday and links to Thursday on the schedule.
describe.each(['America/Los_Angeles', 'UTC', 'Asia/Tokyo'])(
  'MyMatchesSection on a device in %s',
  (zone) => {
    let zoneBefore: string | undefined;
    beforeAll(() => {
      zoneBefore = process.env.TZ;
      process.env.TZ = zone;
    });
    afterAll(() => {
      process.env.TZ = zoneBefore;
    });
    beforeEach(() => {
      mockUseCanScoreMatch.mockReturnValue({ canScore: true });
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(TUESDAY_NOON);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const lateMatch: MatchWithOpponent = {
      ...matchInfo,
      match: { ...matchInfo.match, date: '2026-12-18T02:00:00.000Z' } as Match,
    };
    const lateOwed: MatchWithOpponent = {
      ...owedMatch,
      // 9 PM Thu 10 Dec 2026, league time.
      match: { ...owedMatch.match, date: '2026-12-11T02:00:00.000Z' } as Match,
    };

    it('names and links the league night, and prints the owed day in league time', () => {
      renderSection([lateMatch], false, [lateOwed]);

      expect(nightLabel()).toHaveTextContent(/^Thu 12\.17/);
      expect(scheduleAction()).toHaveAttribute('href', '/schedule?date=2026-12-17');
      expect(screen.getByText(/Score owed/)).toHaveTextContent(
        'Score owed · Thu 12.10Thursday, December 10, 2026 vs Corn Stars'
      );
    });
  }
);

describe('OffSeasonCareerLine', () => {
  it("is one line to the team's career on its page", () => {
    render(
      <MemoryRouter>
        <OffSeasonCareerLine team={{ id: 'team-1', name: "Cuzzo's Clinic", logoUrl: null }} />
      </MemoryRouter>
    );

    const link = screen.getByRole('link', { name: 'Career record' });
    expect(link).toHaveAttribute('href', '/teams/cuzzos-clinic#career');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});

// The rivalry line: one batched read for the card's matches still to play.
describe('MyMatchesSection series line', () => {
  const doneMatch: MatchWithOpponent = {
    match: {
      id: 'match-done',
      team1Id: 'team-1',
      team2Id: 'team-4',
      date: THURSDAY_7PM,
      iscompleted: true,
      winner_id: 'team-1',
    } as Match,
    opponent: { id: 'team-4', name: 'Sack Lunch', logoUrl: null },
    weekNumber: 4,
  };

  const NOTE = 'Series counts decided matches only; ties are left out.';

  const records: Record<string, { team1Wins: number; team2Wins: number }> = {
    'team-1-team-2': { team1Wins: 4, team2Wins: 2 },
    'team-1-team-4': { team1Wins: 5, team2Wins: 0 },
  };

  beforeEach(() => {
    mockUseBatchHeadToHead.mockImplementation(() => ({
      getHeadToHead: (a: string, b: string) => records[`${a}-${b}`] ?? null,
    }));
  });

  it('asks once, for the matches still to play only, and prints the line on those rows', () => {
    renderSection([matchInfo, doneMatch]);

    const lastCall = mockUseBatchHeadToHead.mock.calls.at(-1);
    expect(lastCall?.[0]).toEqual([{ team1Id: 'team-1', team2Id: 'team-2' }]);
    expect(lastCall?.[1]).toBe(true);
    // Only the row still to play carries a line; the final row does not.
    expect(screen.getAllByTestId('series')).toHaveLength(1);
    expect(screen.getByTestId('series')).toHaveTextContent('You lead the series 4–2.');
    // The ties note is said once for the list, not on each ticket.
    expect(screen.getAllByText(NOTE)).toHaveLength(1);
  });

  it('says the ties note once when several tickets carry a line', () => {
    renderSection([matchInfo, { ...doneMatch, match: { ...doneMatch.match, iscompleted: false } }]);

    expect(screen.getAllByTestId('series')).toHaveLength(2);
    expect(screen.getAllByText(NOTE)).toHaveLength(1);
  });

  it('asks for nothing and prints no line on a past night', () => {
    renderSection([matchInfo], true);

    expect(mockUseBatchHeadToHead.mock.calls.at(-1)).toEqual([[], false]);
    expect(screen.queryByTestId('series')).not.toBeInTheDocument();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  it('prints no line while the read is out (the rows do not wait)', () => {
    mockUseBatchHeadToHead.mockImplementation(() => ({ getHeadToHead: () => null }));
    renderSection([matchInfo]);

    expect(screen.getByTestId('match-row')).toHaveTextContent('Baggin Rights');
    expect(screen.queryByTestId('series')).not.toBeInTheDocument();
  });

  it('prints no line under three decided meetings', () => {
    mockUseBatchHeadToHead.mockImplementation(() => ({
      getHeadToHead: () => ({ team1Wins: 1, team2Wins: 1 }),
    }));
    renderSection([matchInfo]);

    expect(screen.queryByTestId('series')).not.toBeInTheDocument();
    // No line on any ticket: no note either.
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});

describe('MyMatchesSection focus', () => {
  const row = (id: string, name: string, match: Partial<Match> = {}): MatchWithOpponent => ({
    match: { ...matchInfo.match, id, iscompleted: false, ...match } as Match,
    opponent: { id: `team-${id}`, name, logoUrl: null },
    weekNumber: 4,
  });
  const pair = [row('a', 'Bag Bandits'), row('b', 'Corn Stars')];
  const started = { isDecided: false, gameWins: {} };
  const primary = () =>
    screen.getAllByTestId('match-row').map((element) => element.dataset.primary === 'true');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(THURSDAY_NOON);
  });
  afterEach(() => {
    liveProgress.byId = new Map();
    vi.useRealTimers();
  });

  it('gives one row the main action, and moves it on when the first match is decided', () => {
    const { unmount } = renderSection(pair);
    expect(primary()).toEqual([true, false]);
    unmount();

    liveProgress.byId = new Map([['a', { isDecided: true, gameWins: {} }]]);
    renderSection(pair);
    expect(primary()).toEqual([false, true]);
  });

  it('asks which match to resume when two are being scored, and names both', () => {
    liveProgress.byId = new Map([
      ['a', started],
      ['b', started],
    ]);
    renderSection(pair);
    expect(
      screen.getByText(/2 matches are being scored: Bag Bandits and Corn Stars. Which one/)
    ).toBeInTheDocument();
    expect(primary()).toEqual([false, false]);
  });

  it('asks for the games of final matches only, and hands them to their row', () => {
    mockLiveScoredIds.mockReturnValue(new Set(['a']));
    renderSection([row('a', 'Bag Bandits', { iscompleted: true }), pair[1]]);
    expect(mockLiveScoredIds).toHaveBeenLastCalledWith(['a']);
    const games = screen.getAllByTestId('match-row').map((element) => element.dataset.games);
    expect(games).toEqual(['true', 'false']);
    mockLiveScoredIds.mockReturnValue(new Set());
  });
});
