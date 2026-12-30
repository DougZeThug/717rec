import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { MatchRow } from '@/components/home/MyMatchRow';
import type { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { NO_FOCUS, type TicketFocus } from '@/utils/ticketFocus';

import type { MatchWithOpponent, TeamInfo } from '../myMatchesTypes';

const mockUseCanScoreMatch = vi.hoisted(() => vi.fn(() => ({ canScore: false })));

vi.mock('@/hooks/live-scoring/useCanScoreMatch', () => ({
  useCanScoreMatch: mockUseCanScoreMatch,
}));

const myTeam: TeamInfo = { id: 'team-1', name: 'Three Amigos', logoUrl: null };
const opponent: TeamInfo = { id: 'team-2', name: 'Baggin Rights', logoUrl: null };

const makeMatchInfo = (overrides: Partial<Match> = {}): MatchWithOpponent => ({
  match: {
    id: 'match-9',
    team1Id: 'team-1',
    team2Id: 'team-2',
    // 7pm on Thu 3 Sep 2026, league time (EDT, UTC-4).
    date: '2026-09-03T23:00:00.000Z',
    location: 'Court 1',
    iscompleted: false,
    ...overrides,
  } as Match,
  opponent,
  weekNumber: 4,
});

const renderRow = (matchInfo = makeMatchInfo(), linked?: boolean) =>
  render(
    <MemoryRouter>
      <MatchRow matchInfo={matchInfo} myTeam={myTeam} linked={linked} />
    </MemoryRouter>
  );

describe('MyMatchRow and live scoring', () => {
  const renderWith = (canScore: boolean, liveProgress?: LiveProgress) => {
    mockUseCanScoreMatch.mockReturnValue({ canScore });
    return render(
      <MemoryRouter>
        <MatchRow matchInfo={makeMatchInfo()} myTeam={myTeam} liveProgress={liveProgress} />
      </MemoryRouter>
    );
  };
  const decided = { isDecided: true, gameWins: { 'team-1': 2, 'team-2': 1 } };

  it('offers Resume once a game is on record', () => {
    renderWith(true, { isDecided: false, gameWins: {} });
    const link = screen.getByRole('link', {
      name: 'Resume live scoring, Three Amigos vs Baggin Rights',
    });
    expect(link).toHaveTextContent('Resume');
    expect(link).toHaveAttribute('href', '/matches/match-9/live');
  });

  it('shows the games of a decided match as waiting, not as final', () => {
    renderWith(true, decided);
    const link = screen.getByRole('link', { name: /Awaiting confirmation/ });
    expect(link).toHaveTextContent('2–1Awaiting confirmation');
    expect(link).toHaveAttribute('href', '/matches/match-9/live');
    expect(screen.queryByText('Score')).not.toBeInTheDocument();
    expect(screen.queryByText('Final')).not.toBeInTheDocument();
  });

  it('never shows those games to someone who may not score the match', () => {
    renderWith(false, decided);
    expect(screen.queryByText(/2–1/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Awaiting confirmation/)).not.toBeInTheDocument();
  });
});

const scheduleLink = () =>
  screen.getAllByRole('link').find((link) => link.getAttribute('href')?.startsWith('/schedule'));

const scoreLink = () => screen.queryByRole('link', { name: /^Score match, / });

beforeEach(() => {
  mockUseCanScoreMatch.mockReturnValue({ canScore: false });
});

describe('MyMatchRow link', () => {
  // UX audit SC-04: the row pointed at a bare /schedule, which opens on
  // whichever night the page guesses — never the one a previous match is on.
  it('points at the night the match is on, and the match itself', () => {
    renderRow();

    expect(scheduleLink()).toHaveAttribute('href', '/schedule?date=2026-09-03#match-match-9');
  });

  it('points at a previous match the same way', () => {
    renderRow(makeMatchInfo({ iscompleted: true }));

    expect(scheduleLink()).toHaveAttribute('href', '/schedule?date=2026-09-03#match-match-9');
  });

  // "Date TBD" matches exist; the row must still go somewhere sensible.
  it('falls back to the whole schedule when the match has no date', () => {
    renderRow(makeMatchInfo({ date: null as unknown as string }));

    expect(scheduleLink()).toHaveAttribute('href', '/schedule');
    expect(scheduleLink()).toHaveTextContent('TBD');
  });

  // On the Schedule itself the link would only clear the reader's own filters.
  it('has no schedule link when the row is on the Schedule, and still offers Score', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    renderRow(makeMatchInfo(), false);

    expect(scheduleLink()).toBeUndefined();
    expect(screen.getByText('7:00')).toBeInTheDocument();
    expect(screen.getByText('Baggin Rights')).toBeInTheDocument();
    expect(scoreLink()).toHaveAttribute('href', '/matches/match-9/live');
  });

  it.each([
    ['canceled', 'Canceled'],
    ['postponed', 'Postponed'],
  ] as const)('says %s on a called-off match and never Score', (status, label) => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    renderRow(makeMatchInfo({ status }));

    expect(screen.getByText(label)).toBeInTheDocument();
    expect(scoreLink()).not.toBeInTheDocument();
  });

  // The stub and the opponent are one link; the Score button sits beside it.
  it('never puts a link inside another link', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    const { container } = renderRow();

    expect(container.querySelectorAll('a a')).toHaveLength(0);
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(scheduleLink()).not.toContainElement(scoreLink());
  });
});

// The stub and the link read league time (America/New_York), not the device
// clock, so a player away from Lancaster sees the time the league plays.
// Node reads process.env.TZ again whenever it changes.
describe.each(['America/New_York', 'America/Los_Angeles', 'UTC', 'Asia/Tokyo'])(
  'MyMatchRow on a device in %s',
  (zone) => {
    const originalTz = process.env.TZ;
    beforeAll(() => {
      process.env.TZ = zone;
    });
    afterAll(() => {
      process.env.TZ = originalTz;
    });

    it.each([
      // 9 PM Thu 17 Dec is stored as 02:00 UTC on Friday.
      ['2026-12-18T02:00:00.000Z', '9:00', '2026-12-17'],
      ['2026-12-17T23:30:00.000Z', '6:30', '2026-12-17'],
      // The first Thursdays after the clocks change (EST, then EDT).
      ['2026-11-06T02:00:00.000Z', '9:00', '2026-11-05'],
      ['2026-03-13T01:00:00.000Z', '9:00', '2026-03-12'],
    ])('prints %s as %s PM on the night %s', (date, clock, night) => {
      renderRow(makeMatchInfo({ date }));

      expect(screen.getByText(clock)).toBeInTheDocument();
      expect(screen.getByText('PM')).toBeInTheDocument();
      expect(scheduleLink()).toHaveAttribute('href', `/schedule?date=${night}#match-match-9`);
    });
  }
);

describe('MyMatchRow fixture', () => {
  it('prints the time with PM under it, then vs and the opponent', () => {
    renderRow();

    const link = scheduleLink();
    expect(link).toHaveTextContent(/^7:00PM.*vsBaggin Rights$/);
    expect(screen.getByText('7:00')).toHaveClass('paper-display');
    expect(screen.getByText('PM')).toHaveClass('paper-mono');
  });

  // The label row names the member's team's night; each row names only the opponent.
  it('does not repeat my own team on the row', () => {
    renderRow();

    expect(screen.queryByText('Three Amigos')).not.toBeInTheDocument();
  });

  // jsdom does no layout, so this pins the classes: a long name wraps, and no
  // word of it is cut.
  it('never cuts a long opponent name', () => {
    renderRow();

    const name = screen.getByText('Baggin Rights');
    expect(name).toHaveClass('paper-display', 'break-words');
    expect(name).not.toHaveClass('truncate');
    expect(name).not.toHaveClass('line-clamp-2');
  });

  it('draws no icons', () => {
    const { container } = renderRow();

    expect(container.querySelector('svg')).not.toBeInTheDocument();
  });
});

describe('MyMatchRow Score button', () => {
  it('links an open match to live scoring for someone who may score it', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    renderRow(makeMatchInfo({ iscompleted: null }));

    const link = scoreLink();
    expect(link).toHaveAccessibleName('Score match, Three Amigos vs Baggin Rights');
    expect(link).toHaveTextContent('Score');
    expect(link).toHaveAttribute('href', '/matches/match-9/live');
    // A 44px tap target, and no colour until the card makes it the main action.
    expect(link).toHaveClass('min-h-11');
    expect(link).not.toHaveClass('bg-paper-orange');
  });

  it('leaves the action cell empty for someone who may not score it', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: false });
    renderRow();

    expect(scoreLink()).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  // Tonight's card can hold the 6:30 game, already final, next to the 8:30 game.
  // Each row decides for itself whether it is played.
  it('shows the result, not Score, on a final match', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    renderRow(
      makeMatchInfo({
        iscompleted: true,
        winnerId: 'team-2',
        team1_game_wins: 1,
        team2_game_wins: 2,
      })
    );

    expect(scoreLink()).not.toBeInTheDocument();
    expect(screen.getByText('L 1–2')).toBeInTheDocument();
    expect(screen.getByText('Final')).toBeInTheDocument();
    expect(screen.queryByText('PM')).not.toBeInTheDocument();
  });
});

describe('MyMatchRow result box', () => {
  // Game wins from the member's side, whichever side of the match they are on.
  it.each([
    [
      'team 1, won',
      { winnerId: 'team-1', team1_game_wins: 2, team2_game_wins: 1 },
      'W 2–1',
      'Win, 2 to 1',
    ],
    [
      'team 1, lost',
      { winnerId: 'team-2', team1_game_wins: 1, team2_game_wins: 2 },
      'L 1–2',
      'Loss, 1 to 2',
    ],
    ['team 1, tied', { team1_game_wins: 1, team2_game_wins: 1 }, 'T 1–1', 'Tie, 1 to 1'],
    [
      'team 2, won',
      {
        team1Id: 'team-2',
        team2Id: 'team-1',
        winnerId: 'team-1',
        team1_game_wins: 0,
        team2_game_wins: 2,
      },
      'W 2–0',
      'Win, 2 to 0',
    ],
    [
      'team 2, lost',
      {
        team1Id: 'team-2',
        team2Id: 'team-1',
        winnerId: 'team-2',
        team1_game_wins: 2,
        team2_game_wins: 1,
      },
      'L 1–2',
      'Loss, 1 to 2',
    ],
  ])('prints the result for %s', (_case, overrides, printed, spoken) => {
    renderRow(makeMatchInfo({ iscompleted: true, ...overrides }));

    const box = screen.getByText(printed);
    expect(box).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText(spoken)).toHaveClass('sr-only');
  });

  // The letter comes from the recorded winner, not the game counts. An admin
  // can record a 1–0 result while the game counts stay empty or 0–0. Counts
  // that do not agree with the result are hidden: the box reads FINAL.
  it.each([
    [
      'a recorded win with no game counts',
      { winnerId: 'team-1' },
      'W · FINAL',
      'Win, final, game score not recorded',
    ],
    [
      'a recorded loss with no game counts',
      { winnerId: 'team-2' },
      'L · FINAL',
      'Loss, final, game score not recorded',
    ],
    [
      'a recorded win with 0–0 game counts',
      { winnerId: 'team-1', team1_game_wins: 0, team2_game_wins: 0 },
      'W · FINAL',
      'Win, final, game score not recorded',
    ],
    [
      'a recorded win with counts that contradict it',
      { winnerId: 'team-1', team1_game_wins: 1, team2_game_wins: 2 },
      'W · FINAL',
      'Win, final, game score not recorded',
    ],
    [
      'a completed match with no winner and no game counts',
      {},
      'T · FINAL',
      'Tie, final, game score not recorded',
    ],
    [
      'a completed match with no winner',
      { team1_game_wins: 1, team2_game_wins: 1 },
      'T 1–1',
      'Tie, 1 to 1',
    ],
  ])('prints %s from the recorded result', (_case, overrides, printed, spoken) => {
    renderRow(makeMatchInfo({ iscompleted: true, ...overrides }));

    expect(screen.getByText(printed)).toBeInTheDocument();
    expect(screen.getByText(spoken)).toHaveClass('sr-only');
  });

  it('fills a win with ink and outlines a loss', () => {
    const { unmount } = renderRow(
      makeMatchInfo({
        iscompleted: true,
        winnerId: 'team-1',
        team1_game_wins: 2,
        team2_game_wins: 1,
      })
    );
    expect(screen.getByText('W 2–1').parentElement).toHaveClass('bg-paper-ink', 'text-paper-cream');
    unmount();

    renderRow(
      makeMatchInfo({
        iscompleted: true,
        winnerId: 'team-2',
        team1_game_wins: 1,
        team2_game_wins: 2,
      })
    );
    expect(screen.getByText('L 1–2').parentElement).not.toHaveClass('bg-paper-ink');
    expect(screen.getByText('L 1–2').parentElement).toHaveClass('border-paper-ink');
  });

  // The time and the opponent print faded; the result keeps full contrast.
  it('dims a final row but not its result', () => {
    renderRow(
      makeMatchInfo({
        iscompleted: true,
        winnerId: 'team-1',
        team1_game_wins: 2,
        team2_game_wins: 1,
      })
    );

    expect(screen.getByText('Final').parentElement).toHaveClass('opacity-[0.65]');
    expect(screen.getByText('Baggin Rights').closest('.opacity-\\[0\\.65\\]')).not.toBeNull();
    expect(screen.getByText('W 2–1').closest('.opacity-\\[0\\.65\\]')).toBeNull();
  });

  // On a small phone the finished match gives its room to the one still to play
  // (measured in e2e/next-match.spec.ts). The open row keeps logo and size.
  it('shortens a final row on a small phone, and never an open one', () => {
    const logoBox = (container: HTMLElement) => container.querySelector('.size-10');
    const { container, unmount } = renderRow(makeMatchInfo({ iscompleted: true }));
    expect(logoBox(container)).toHaveClass('hidden', 'min-[360px]:block');
    expect(scheduleLink()).toHaveClass('basis-[11rem]');
    unmount();

    const open = renderRow();
    expect(logoBox(open.container)).not.toHaveClass('hidden');
    expect(screen.getByText('Baggin Rights')).toHaveClass('text-[20px]');
    expect(scheduleLink()).toHaveClass('basis-[16.5rem]');
  });

  it('does not dim an open row', () => {
    const { container } = renderRow();

    expect(container.querySelector('.opacity-\\[0\\.65\\]')).toBeNull();
  });
});

describe('MyMatchRow series line', () => {
  const line = {
    printed: 'You lead the series 4–2.',
    spoken: 'You lead the series, 4 wins to 2 losses.',
  };

  const renderWithLine = (matchInfo = makeMatchInfo()) =>
    render(
      <MemoryRouter>
        <MatchRow matchInfo={matchInfo} myTeam={myTeam} seriesLine={line} />
      </MemoryRouter>
    );

  it('prints the line under the opponent and speaks it without the dash', () => {
    renderWithLine();

    const series = screen.getByTestId('series-line');
    expect(series).toHaveTextContent('You lead the series 4–2.');
    // The schedule link carries it, so a screen reader hears it with the
    // opponent. (jsdom joins the stacked lines with no space; a browser
    // separates the flex items.)
    expect(scheduleLink()).toHaveAccessibleName(
      /Baggin Rights\s*You lead the series, 4 wins to 2 losses\./
    );
  });

  it('keeps the score on one line and the text unchanged', () => {
    renderWithLine();

    // A browser may break after the en dash ("4–" then "2."): the score is
    // one unbreakable word.
    const score = screen.getByText('4–2.');
    expect(score).toHaveClass('whitespace-nowrap');
    expect(score.parentElement?.textContent).toBe('You lead the series 4–2.');
    expect(screen.getByTestId('series-line')).toHaveTextContent('You lead the series 4–2.');
  });

  it('drops the line once the match is final', () => {
    renderWithLine(
      makeMatchInfo({
        iscompleted: true,
        winner_id: 'team-1',
        loser_id: 'team-2',
        team1_game_wins: 2,
        team2_game_wins: 0,
      } as Partial<Match>)
    );

    expect(screen.queryByTestId('series-line')).not.toBeInTheDocument();
  });

  it('has no line by default', () => {
    renderRow();
    expect(screen.queryByTestId('series-line')).not.toBeInTheDocument();
  });
});

describe('MyMatchRow focus', () => {
  const renderFocus = (focus: Partial<TicketFocus>, liveProgress?: LiveProgress) => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    return render(
      <MemoryRouter>
        <MatchRow
          matchInfo={makeMatchInfo()}
          myTeam={myTeam}
          liveProgress={liveProgress}
          focus={{ ...NO_FOCUS, ...focus }}
        />
      </MemoryRouter>
    );
  };
  const started = { isDecided: false, gameWins: {} };

  it('colours the action of the next match and marks it "Up next"', () => {
    renderFocus({ primaryId: 'match-9', upNextId: 'match-9' });
    expect(scoreLink()).toHaveTextContent('Score match');
    expect(scoreLink()).toHaveClass('bg-paper-orange');
    expect(scheduleLink()).toHaveTextContent('Up next · vsBaggin Rights');
  });

  it('colours Resume on the match being scored, and marks it "In play"', () => {
    renderFocus({ primaryId: 'match-9' }, started);
    expect(screen.getByRole('link', { name: /^Resume/ })).toHaveClass('bg-paper-orange');
    expect(scheduleLink()).toHaveTextContent('In play · vsBaggin Rights');
  });

  it('colours neither of two matches in play, and keeps Resume on each', () => {
    renderFocus({ conflictIds: ['match-9', 'match-10'] }, started);
    expect(screen.getByRole('link', { name: /^Resume/ })).not.toHaveClass('bg-paper-orange');
    expect(scheduleLink()).toHaveTextContent('In play · vs');
  });

  it('keeps the action of another match, without the colour', () => {
    renderFocus({ primaryId: 'match-10', upNextId: 'match-10' });
    expect(scoreLink()).toHaveAttribute('href', '/matches/match-9/live');
    expect(scoreLink()).not.toHaveClass('bg-paper-orange');
    expect(scheduleLink()).not.toHaveTextContent('Up next');
  });
});

describe('MyMatchRow result link', () => {
  const final = makeMatchInfo({
    iscompleted: true,
    winnerId: 'team-1',
    team1_game_wins: 2,
    team2_game_wins: 0,
  });
  const renderFinal = (hasGames: boolean) =>
    render(
      <MemoryRouter>
        <MatchRow matchInfo={final} myTeam={myTeam} hasGames={hasGames} />
      </MemoryRouter>
    );

  it('opens the games of its own match', () => {
    renderFinal(true);
    const link = screen.getByRole('link', { name: /View games, Three Amigos vs Baggin Rights$/ });
    expect(link).toHaveTextContent('W 2–0');
    expect(link).toHaveAttribute('href', '/matches/match-9/live');
  });

  it('is plain text when no games were recorded', () => {
    renderFinal(false);
    expect(screen.getByText('W 2–0')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /View games/ })).not.toBeInTheDocument();
  });
});
