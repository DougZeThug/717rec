import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';
import { getLeagueTimeUtc } from '@/utils/timezone';

const mockUseTheme = vi.hoisted(() => vi.fn());
const mockUseAdminAccess = vi.hoisted(() => vi.fn());
const mockUseMatchPrediction = vi.hoisted(() => vi.fn());
const mockUseCanScoreMatch = vi.hoisted(() => vi.fn());

vi.mock('next-themes', () => ({ useTheme: () => mockUseTheme() }));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => mockUseAdminAccess() }));
vi.mock('@/hooks/useMatchPrediction', () => ({
  useMatchPrediction: (params: unknown) => mockUseMatchPrediction(params),
}));
vi.mock('@/hooks/live-scoring/useCanScoreMatch', () => ({
  useCanScoreMatch: (match: unknown) => mockUseCanScoreMatch(match),
}));

vi.mock('@/components/matches', () => ({
  MatchInteractions: ({ matchId }: { matchId: string }) => (
    <div data-testid="match-interactions">interactions:{matchId}</div>
  ),
}));

vi.mock('@/components/transitions/TransitionLink', () => ({
  TransitionLink: ({
    to,
    children,
    className,
    'aria-label': ariaLabel,
  }: {
    to: string;
    children: React.ReactNode;
    className?: string;
    'aria-label'?: string;
  }) => (
    <a href={to} className={className} aria-label={ariaLabel}>
      {children}
    </a>
  ),
}));

vi.mock('@/components/schedule/MatchHeadToHead', () => ({
  MatchHeadToHead: () => <div data-testid="h2h">h2h</div>,
}));

vi.mock('@/components/schedule/MatchCountdown', () => ({
  default: ({ matchDate }: { matchDate: string }) => (
    <div data-testid="countdown">countdown:{matchDate}</div>
  ),
}));

vi.mock('@/components/schedule/MatchPrediction', () => ({
  MatchPrediction: () => <div data-testid="prediction">prediction</div>,
}));

vi.mock('@/components/live-scoring/MatchRecapDialog', () => ({
  MatchRecapDialog: ({ trigger }: { trigger: React.ReactNode }) => (
    <div data-testid="recap-dialog">{trigger}</div>
  ),
}));

import MatchCard from '../MatchCard';

const teamDetails = (team_id: string, name: string): NonNullable<Match['team1Details']> => ({
  team_id,
  name,
  image_url: `https://example.com/${team_id}.png`,
  logo_url: null,
  divisionName: 'Division A',
  division_id: 'div-1',
  power_score: 1500,
  sos: 0.5,
});

const baseMatch: Match = {
  id: 'match-1',
  team1Id: 't1',
  team2Id: 't2',
  date: '2026-08-01T18:00:00.000Z',
  team1Details: teamDetails('t1', 'Team Alpha'),
  team2Details: teamDetails('t2', 'Team Beta'),
};

// MatchCard takes head-to-head from its time-slot group. These tests are not
// about that row (it is mocked), so every card gets "no record, not loading".
const noH2H = { prefetchedH2H: null, isBatchH2HLoading: false };

const prediction = {
  probA: 0.7,
  probB: 0.3,
  favored: 'A' as const,
  confidence: 'medium' as const,
};

describe('MatchCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseTheme.mockReturnValue({ resolvedTheme: 'light' });
    mockUseAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    mockUseMatchPrediction.mockReturnValue({
      prediction,
      isUpsetResult: false,
      isLoading: false,
    });
    mockUseCanScoreMatch.mockReturnValue({ canScore: false, isAdmin: false, isLoading: false });
  });

  it('renders a completed match with team names, Final badge, game-win score and upset tag', () => {
    mockUseMatchPrediction.mockReturnValue({
      prediction,
      isUpsetResult: true,
      isLoading: false,
    });

    render(
      <MatchCard
        {...noH2H}
        match={{
          ...baseMatch,
          iscompleted: true,
          winnerId: 't1',
          team1_game_wins: 3,
          team2_game_wins: 1,
        }}
      />
    );

    expect(screen.getByText('Team Alpha')).toBeInTheDocument();
    expect(screen.getByText('Team Beta')).toBeInTheDocument();
    expect(screen.getByText('Final')).toBeInTheDocument();
    // Game-win score renders from team*_game_wins for completed matches.
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    // isUpsetResult -> UpsetTag (rendered for real).
    expect(screen.getByText('Upset')).toBeInTheDocument();
    // Interactions render for completed matches by default.
    expect(screen.getByTestId('match-interactions')).toHaveTextContent('interactions:match-1');
  });

  // The paper card prints the score bare, in light and dark: no fill, shadow or
  // round corners (dark:bg-muted/40 used to survive a paper override).
  it.each([
    ['light', 'flex items-center gap-2 px-4 py-1.5'],
    ['dark', 'flex items-center gap-2 px-4 py-1.5'],
  ])('prints the score for the %s theme', (theme, classes) => {
    mockUseTheme.mockReturnValue({ theme, resolvedTheme: theme });

    render(
      <MatchCard
        {...noH2H}
        match={{
          ...baseMatch,
          iscompleted: true,
          winnerId: 't1',
          team1_game_wins: 3,
          team2_game_wins: 1,
        }}
      />
    );

    expect(screen.getByText('3').parentElement).toHaveAttribute('class', classes);
  });

  // On paper the Upset tag prints like the Weekly Recap upset pill: a square
  // orange tag with no icon (paper.css). The word stays in light and dark.
  it.each(['light', 'dark'])('keeps the word Upset in the %s theme', (theme) => {
    mockUseTheme.mockReturnValue({ theme, resolvedTheme: theme });
    mockUseMatchPrediction.mockReturnValue({ prediction, isUpsetResult: true, isLoading: false });

    render(
      <MatchCard
        {...noH2H}
        match={{
          ...baseMatch,
          iscompleted: true,
          winnerId: 't2',
          team1_game_wins: 1,
          team2_game_wins: 3,
        }}
      />
    );

    const tag = screen.getByText('Upset').parentElement as HTMLElement;
    expect(tag).toHaveClass('paper-tag', 'paper-tag-keep', 'paper-recap-pill');
    expect(tag).toHaveClass('rounded-full', 'bg-gradient-to-r', 'from-orange-700', 'to-red-700');
    expect(tag).toHaveAttribute('title', 'The underdog won this one');
    // The word alone: no icon and nothing that pulses.
    expect(tag.querySelector('svg')).toBeNull();
  });

  it('has a hidden ticket-stub tear line for the paper look', () => {
    const { container } = render(<MatchCard {...noH2H} match={baseMatch} />);

    expect(container.querySelector('.paper-match .paper-tear')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });

  it('marks the winner with a word, not colour alone', () => {
    const { rerender } = render(
      <MatchCard
        {...noH2H}
        match={{
          ...baseMatch,
          iscompleted: true,
          winnerId: 't1',
          team1_game_wins: 3,
          team2_game_wins: 1,
        }}
      />
    );

    // Exactly one "Won" marker, and it sits beside the winning team's name.
    const wonTags = screen.getAllByText('Won');
    expect(wonTags).toHaveLength(1);
    expect(wonTags[0].parentElement).toHaveTextContent('Team Alpha');
    // The winner's name and score use the theme green; the loser stays plain.
    expect(screen.getByText('Team Alpha')).toHaveClass('text-success');
    expect(screen.getByText('Team Beta')).toHaveClass('text-foreground');
    expect(screen.getByText('3')).toHaveClass('text-success');
    expect(screen.getByText('1')).toHaveClass('text-muted-foreground');

    // An unfinished match marks nobody.
    rerender(<MatchCard {...noH2H} match={{ ...baseMatch, iscompleted: false }} />);
    expect(screen.queryByText('Won')).not.toBeInTheDocument();
  });

  // The winner comes from the recorded winner, never the game counts. With no
  // usable counts the card prints "Final", not a made-up 0–0.
  it.each([
    ['no game counts', {}],
    ['0–0 game counts', { team1_game_wins: 0, team2_game_wins: 0 }],
    ['counts that contradict the winner', { team1_game_wins: 1, team2_game_wins: 2 }],
  ])('marks the recorded winner and prints Final with %s', (_case, counts) => {
    render(
      <MatchCard
        {...noH2H}
        match={{ ...baseMatch, iscompleted: true, winnerId: 't1', ...counts }}
      />
    );

    const wonTags = screen.getAllByText('Won');
    expect(wonTags).toHaveLength(1);
    expect(wonTags[0].parentElement).toHaveTextContent('Team Alpha');
    // The status badge and the score area both read Final.
    expect(screen.getAllByText('Final')).toHaveLength(2);
    expect(screen.queryByText('0')).not.toBeInTheDocument();
    expect(screen.queryByText('2')).not.toBeInTheDocument();
  });

  it('marks nobody on a tie and prints the level game counts', () => {
    render(
      <MatchCard
        {...noH2H}
        match={{ ...baseMatch, iscompleted: true, team1_game_wins: 1, team2_game_wins: 1 }}
      />
    );

    expect(screen.queryByText('Won')).not.toBeInTheDocument();
    expect(screen.getAllByText('1')).toHaveLength(2);
  });

  it('fires onEdit and onDelete for an upcoming match when admin access is granted', () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    const match: Match = { ...baseMatch, iscompleted: false };

    render(<MatchCard {...noH2H} match={match} onEdit={onEdit} onDelete={onDelete} />);

    // Upcoming match shows countdown, not the Final badge.
    expect(screen.queryByText('Final')).not.toBeInTheDocument();
    expect(screen.getByTestId('countdown')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit match' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit).toHaveBeenCalledWith(match);

    fireEvent.click(screen.getByRole('button', { name: 'Delete match' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith('match-1');
  });

  it('hides admin action buttons when admin access is not granted', () => {
    mockUseAdminAccess.mockReturnValue({ isAdminAccessGranted: false });

    render(
      <MatchCard
        {...noH2H}
        match={{ ...baseMatch, iscompleted: false }}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.queryByRole('button', { name: 'Edit match' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete match' })).not.toBeInTheDocument();
  });

  it('links authorized scorers to live scoring for upcoming matches', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true, isAdmin: false, isLoading: false });

    render(<MatchCard {...noH2H} match={{ ...baseMatch, iscompleted: false }} />);

    // The visible words start the name (WCAG 2.5.3), and the teams tell cards apart.
    const link = screen.getByRole('link', {
      name: 'Live score this match, Team Alpha vs Team Beta',
    });
    expect(link).toHaveTextContent('Live score this match');
    expect(link).toHaveAttribute('href', '/matches/match-1/live');
    // jsdom does no layout, so this pins the class. The button was 40px tall, under the 44px tap size.
    expect(link).toHaveClass('min-h-[44px]');
  });

  it('hides the live scoring link from users who cannot score', () => {
    render(<MatchCard {...noH2H} match={{ ...baseMatch, iscompleted: false }} />);

    expect(screen.queryByText('Live score this match')).not.toBeInTheDocument();
  });

  it('hides the live scoring link for completed and postponed matches', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true, isAdmin: true, isLoading: false });

    const { rerender } = render(
      <MatchCard {...noH2H} match={{ ...baseMatch, iscompleted: true }} />
    );
    expect(screen.queryByText('Live score this match')).not.toBeInTheDocument();

    rerender(
      <MatchCard {...noH2H} match={{ ...baseMatch, status: 'postponed', iscompleted: false }} />
    );
    expect(screen.queryByText('Live score this match')).not.toBeInTheDocument();
  });

  // Doug, 2026-11-09: on match night everyone who cannot score a match can
  // still open its live page, view only.
  describe('Watch live', () => {
    // Built in league time: "today" is the league night, whatever the test
    // machine's zone (MatchCardCtas.leagueNight.test.tsx runs four of them).
    const matchDay: Match = {
      ...baseMatch,
      iscompleted: false,
      date: getLeagueTimeUtc(2026, 8, 1, 18, 30).toISOString(),
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(getLeagueTimeUtc(2026, 8, 1, 12, 0));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('offers a non-scorer a full-width link to the live page on match day', () => {
      render(<MatchCard {...noH2H} match={matchDay} />);

      const link = screen.getByRole('link', { name: 'Watch live, Team Alpha vs Team Beta' });
      expect(link).toHaveTextContent('Watch live');
      expect(link).toHaveAttribute('href', '/matches/match-1/live');
      expect(link).toHaveClass('min-h-[44px]', 'w-full');
      expect(screen.queryByText('Live score this match')).not.toBeInTheDocument();
    });

    it('gives a scorer only the live scoring link', () => {
      mockUseCanScoreMatch.mockReturnValue({ canScore: true, isAdmin: false, isLoading: false });
      render(<MatchCard {...noH2H} match={matchDay} />);

      expect(screen.getByText('Live score this match')).toBeInTheDocument();
      expect(screen.queryByText('Watch live')).not.toBeInTheDocument();
    });

    it('offers nothing while the scorer check is still loading', () => {
      mockUseCanScoreMatch.mockReturnValue({ canScore: false, isAdmin: false, isLoading: true });
      render(<MatchCard {...noH2H} match={matchDay} />);

      expect(screen.queryByText('Watch live')).not.toBeInTheDocument();
      expect(screen.queryByText('Live score this match')).not.toBeInTheDocument();
    });

    it('offers nothing on another day', () => {
      render(
        <MatchCard
          {...noH2H}
          match={{ ...matchDay, date: new Date(2026, 7, 2, 18, 30).toISOString() }}
        />
      );

      expect(screen.queryByText('Watch live')).not.toBeInTheDocument();
      expect(screen.queryByText('Live score this match')).not.toBeInTheDocument();
    });

    it.each([
      ['completed', { iscompleted: true }],
      ['postponed', { status: 'postponed' as const }],
      ['canceled', { status: 'canceled' as const }],
    ])('offers nothing for a %s match', (_state, overrides) => {
      render(<MatchCard {...noH2H} match={{ ...matchDay, ...overrides }} />);

      expect(screen.queryByText('Watch live')).not.toBeInTheDocument();
      expect(screen.queryByText('Live score this match')).not.toBeInTheDocument();
    });

    // matchTransformers maps a missing team to an empty id.
    it('offers nothing while a team is still missing', () => {
      render(
        <MatchCard {...noH2H} match={{ ...matchDay, team2Id: '', team2Details: undefined }} />
      );

      expect(screen.queryByText('Watch live')).not.toBeInTheDocument();
    });
  });

  describe('a match in live scoring', () => {
    const tonight: Match = {
      ...baseMatch,
      iscompleted: false,
      date: getLeagueTimeUtc(2026, 8, 6, 20, 30).toISOString(),
    };
    const inPlay: LiveProgress = { isDecided: false, gameWins: { t2: 1 } };
    const decided: LiveProgress = { isDecided: true, gameWins: { t1: 1, t2: 2 } };
    const names = 'Team Alpha vs Team Beta';

    // The score row: both numbers and, for a live score, the line under them.
    const scoreRow = () => screen.getAllByText('–')[0].parentElement?.parentElement?.parentElement;

    const renderLive = (liveProgress?: LiveProgress, match: Match = tonight, canScore = true) => {
      mockUseCanScoreMatch.mockReturnValue({ canScore, isAdmin: false, isLoading: false });
      return render(<MatchCard {...noH2H} match={match} liveProgress={liveProgress} />);
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      // Before the start time: a scorer can start early, so a countdown could show.
      vi.setSystemTime(getLeagueTimeUtc(2026, 8, 6, 20, 0));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      {
        state: 'in play',
        progress: inPlay,
        row: '0–1In play',
        cta: 'Resume live scoring',
      },
      {
        state: 'decided',
        progress: decided,
        row: '1–2Awaiting confirmation',
        cta: 'View games',
      },
    ])('shows a scorer the live games of a match $state, once', ({ progress, row, cta }) => {
      renderLive(progress);

      expect(scoreRow()).toHaveTextContent(row);
      const link = screen.getByRole('link', { name: `${cta}, ${names}` });
      expect(link).toHaveTextContent(cta);
      expect(link).toHaveAttribute('href', '/matches/match-1/live');
      expect(screen.queryAllByText(/Awaiting confirmation/)).toHaveLength(
        progress.isDecided ? 1 : 0
      );
    });

    it('marks no winner before an admin confirms', () => {
      renderLive(decided);

      expect(screen.queryByText('Won')).not.toBeInTheDocument();
      expect(screen.queryByText('Final')).not.toBeInTheDocument();
      expect(screen.getByText('2')).toHaveClass('text-muted-foreground');
      expect(screen.getByText('Team Beta')).toHaveClass('text-foreground');
    });

    it.each([
      ['in play', inPlay],
      ['decided', decided],
    ])('never shows the live score of a match %s to a non-scorer', (_state, progress) => {
      renderLive(progress, tonight, false);

      expect(screen.getByText('vs')).toBeInTheDocument();
      expect(screen.queryByText(/^[012]$/)).not.toBeInTheDocument();
      expect(screen.queryByText(/In play|Awaiting confirmation|View games/)).toBeNull();
      expect(screen.getByRole('link', { name: `Watch live, ${names}` })).toBeInTheDocument();
    });

    it.each([
      ['a scorer', true],
      ['a non-scorer', false],
    ])('shows %s no countdown and no prediction once a game is on record', (_who, canScore) => {
      renderLive(inPlay, tonight, canScore);

      expect(screen.queryByTestId('countdown')).not.toBeInTheDocument();
      expect(screen.queryByTestId('prediction')).not.toBeInTheDocument();
    });

    // Also what a failed live read gives: no entry for the match.
    it('keeps the countdown, the prediction and "vs" with no live progress', () => {
      renderLive(undefined);

      expect(screen.getByTestId('countdown')).toBeInTheDocument();
      expect(screen.getByTestId('prediction')).toBeInTheDocument();
      expect(screen.getByText('vs')).toBeInTheDocument();
      expect(screen.queryByText('0')).not.toBeInTheDocument();
      expect(screen.getByText('Live score this match')).toBeInTheDocument();
    });

    it.each([
      ['on a later night', getLeagueTimeUtc(2026, 8, 13, 20, 30).toISOString()],
      ['with no date', undefined],
    ])('changes nothing but the button on a match %s', (_case, date) => {
      renderLive(decided, { ...tonight, date });

      expect(screen.getByTestId('prediction')).toBeInTheDocument();
      expect(screen.queryAllByTestId('countdown')).toHaveLength(date ? 1 : 0);
      expect(screen.getByText('vs')).toBeInTheDocument();
      expect(screen.queryByText('0')).not.toBeInTheDocument();
      expect(screen.queryByText('View games')).not.toBeInTheDocument();
      expect(screen.getByText('1–2 · Awaiting confirmation')).toBeInTheDocument();
    });

    it('still shows the live games of an earlier night that nobody confirmed', () => {
      renderLive(decided, {
        ...tonight,
        date: getLeagueTimeUtc(2026, 7, 30, 20, 30).toISOString(),
      });

      expect(scoreRow()).toHaveTextContent('1–2Awaiting confirmation');
    });

    // The last live read can outlive the match's official result.
    it('shows the official result, not old live progress, once the match is final', () => {
      renderLive(decided, {
        ...tonight,
        iscompleted: true,
        winnerId: 't1',
        team1_game_wins: 2,
        team2_game_wins: 0,
      });

      expect(screen.getByText('Final')).toBeInTheDocument();
      expect(screen.getByText('2')).toHaveClass('text-success');
      expect(screen.queryByText(/Awaiting confirmation/)).not.toBeInTheDocument();
    });
  });

  // `iscompleted` is nullable. A null row used to fall out of both Schedule
  // tabs and be visible to nobody (UX audit X-13 / L1).
  it('treats a match with no recorded result as upcoming, not finished', () => {
    render(<MatchCard {...noH2H} match={{ ...baseMatch, iscompleted: null }} />);

    expect(screen.queryByText('Final')).not.toBeInTheDocument();
    expect(screen.getByTestId('countdown')).toBeInTheDocument();
  });

  it('renders the postponed status badge for a postponed match', () => {
    render(
      <MatchCard {...noH2H} match={{ ...baseMatch, status: 'postponed', iscompleted: false }} />
    );

    expect(screen.getByText('Postponed')).toBeInTheDocument();
    expect(screen.queryByText('Final')).not.toBeInTheDocument();
  });

  // Both exceptional states read their word from MATCH_STATUS_LABELS, so this
  // covers the second half of that map (UX audit X-13).
  it('renders the canceled status badge for a canceled match', () => {
    render(
      <MatchCard {...noH2H} match={{ ...baseMatch, status: 'canceled', iscompleted: false }} />
    );

    expect(screen.getByText('Canceled')).toBeInTheDocument();
    expect(screen.queryByText('Postponed')).not.toBeInTheDocument();
  });

  it('shows "View match recap" trigger only when the match id is in liveScoredMatchIds', () => {
    const completed: Match = {
      ...baseMatch,
      iscompleted: true,
      team1_game_wins: 3,
      team2_game_wins: 1,
    };

    const { rerender } = render(<MatchCard {...noH2H} match={completed} />);
    expect(screen.queryByText('View match recap')).not.toBeInTheDocument();

    rerender(<MatchCard {...noH2H} match={completed} liveScoredMatchIds={new Set(['other-id'])} />);
    expect(screen.queryByText('View match recap')).not.toBeInTheDocument();

    rerender(<MatchCard {...noH2H} match={completed} liveScoredMatchIds={new Set(['match-1'])} />);
    // Now rendered as a dialog trigger button, not a link.
    const trigger = screen.getByRole('button', { name: /view match recap/i });
    expect(trigger).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /view match recap/i })).not.toBeInTheDocument();
    // jsdom does no layout, so this pins the class. The button was 40px tall, under the 44px tap size.
    expect(trigger).toHaveClass('min-h-[44px]');
  });

  // A link may name one match — Home's "my match" row does. UX audit SC-04.
  it('carries an id a link can point at', () => {
    const { container } = render(<MatchCard {...noH2H} match={baseMatch} />);

    expect(container.querySelector(`#match-${baseMatch.id}`)).not.toBeNull();
  });
});
