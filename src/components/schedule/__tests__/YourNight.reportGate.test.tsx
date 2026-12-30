import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

// The real page part, line, button, form and hooks. Only the services answer.
const league = vi.hoisted(() => ({
  progress: vi.fn(),
  status: vi.fn(),
  send: vi.fn(),
  ownPending: vi.fn(),
  membership: { value: null as unknown },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/services/liveScoring/LiveScoredMatchesService', () => ({
  LiveScoredMatchesService: {
    fetchLiveProgress: league.progress,
    fetchMatchToReport: league.status,
    fetchLiveScoredMatchIds: () => Promise.resolve(new Set()),
  },
}));
vi.mock('@/services/matches/MatchReadService', () => ({
  fetchPendingScoresMatches: () => Promise.resolve([]),
  fetchOwnPendingReportMatchIds: league.ownPending,
}));
vi.mock('@/services/matches/MatchWriteService', () => ({ createScoreSubmission: league.send }));
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, authInitialized: true }),
}));
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false, isLoading: false }),
}));
vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => ({
    membership: league.membership.value,
    activeMembership: league.membership.value,
    isFetching: false,
  }),
}));
vi.mock('@/components/home/useSeriesLines', () => ({ useSeriesLines: () => new Map() }));
vi.mock('@/hooks/useToast', () => ({
  toast: vi.fn(() => ({ id: 'toast' })),
  removeToast: vi.fn(),
}));

import { ScoreReportForms } from '@/components/home/ScoreReportForms';
import { __resetScoreReportStatusForTests } from '@/hooks/scoreReportStatus';
import { DatabaseError } from '@/types/errors';

import YourNight from '../YourNight';

const match = (id: string, date: string, opponent: string) =>
  ({
    id,
    date,
    team1Id: 'me',
    team2Id: `team-${opponent}`,
    team1Details: { id: 'me', name: 'Rail Riders' },
    team2Details: { id: `team-${opponent}`, name: opponent },
    iscompleted: false,
  }) as unknown as Match;
const bandits = match('m-17', '2026-12-18T00:00:00.000Z', 'Bag Bandits');
const dropShots = match('m-10', '2026-12-11T00:00:00.000Z', 'Drop Shots');
const ROW = { team1_id: 'me', team2_id: 'team-Drop Shots', iscompleted: false };
const DECIDED: LiveProgress = { isDecided: true, gameWins: { me: 2, 'team-Drop Shots': 1 } };

const setUp = (nightKey: string, matches = [bandits, dropShots]) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const tree = (key: string, shown: Match[]) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ScoreReportForms>
          <YourNight
            nightKey={key}
            outlook="toCome"
            matches={shown}
            matchesLoading={false}
            slots={[]}
            slotsLoading={false}
          />
        </ScoreReportForms>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const { rerender } = render(tree(nightKey, matches));
  return {
    client,
    show: (key: string, shown = matches) => rerender(tree(key, shown)),
  };
};

// A held button is disabled and hidden by a class, which jsdom does not apply.
const reportButtons = () =>
  screen
    .queryAllByRole('button', { name: /^Report final score/ })
    .filter((button) => !button.classList.contains('invisible'));
const reportButton = () => reportButtons()[0] ?? null;
const findReport = () =>
  waitFor(() => {
    const button = reportButton();
    if (!button) throw new Error('no report button');
    return button;
  });

beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
beforeEach(() => {
  __resetScoreReportStatusForTests();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T00:30:00.000Z'));
  league.progress.mockReset().mockResolvedValue(new Map());
  league.status.mockReset().mockResolvedValue({ match: ROW, isDecided: false });
  league.send.mockReset().mockResolvedValue(true);
  league.ownPending.mockReset().mockResolvedValue([]);
  league.membership.value = { team_id: 'me', is_approved: true, team: { name: 'Rail Riders' } };
});
afterEach(() => vi.useRealTimers());

describe('a report on Your night needs a current answer', () => {
  it('offers no report for another night until its own check answers', async () => {
    const page = setUp('2026-12-17');
    await waitFor(() => expect(screen.getByText(/^Up next/)).toBeInTheDocument());

    let answer: (value: Map<string, LiveProgress>) => void = () => undefined;
    league.progress.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    page.show('2026-12-10');
    await waitFor(() => expect(league.progress).toHaveBeenCalledWith(['m-10']));

    expect(reportButton()).not.toBeInTheDocument();
    expect(screen.queryByText(/Score owed/)).not.toBeInTheDocument();
    expect(screen.getByText(/^Checking score · /)).toBeInTheDocument();
    // The place is held by a button that no key can reach or press.
    expect(document.querySelector('button.invisible')).toBeDisabled();

    act(() => answer(new Map([['m-10', DECIDED]])));
    expect(await screen.findByText(/2–1 · Awaiting confirmation/)).toBeInTheDocument();
    expect(reportButton()).not.toBeInTheDocument();
  });

  it('keeps a checked match as it is while a match is added to the night', async () => {
    const page = setUp('2026-12-10');
    expect(await findReport()).toBeEnabled();
    league.progress.mockReturnValue(new Promise(() => undefined));
    const added = match('m-10b', '2026-12-11T01:00:00.000Z', 'Corn Stars');
    page.show('2026-12-10', [dropShots, added]);

    expect(screen.getByText(/^Score owed · /)).toHaveTextContent('Drop Shots');
    expect(screen.getByText(/^Checking score · /)).toHaveTextContent('Corn Stars');
    expect(reportButtons()).toHaveLength(1);
  });

  it('ignores the late answer for the night that was left', async () => {
    const answers = new Map<string, (value: Map<string, LiveProgress>) => void>();
    league.progress.mockImplementation(
      ([id]: string[]) => new Promise((resolve) => answers.set(id, resolve))
    );
    const old = match('m-3', '2026-12-04T00:00:00.000Z', 'Pin Pals');
    const page = setUp('2026-12-03', [old, dropShots]);
    page.show('2026-12-10');
    await waitFor(() => expect(answers.has('m-10')).toBe(true));
    act(() => answers.get('m-10')?.(new Map([['m-10', DECIDED]])));
    expect(await screen.findByText(/Awaiting confirmation/)).toBeInTheDocument();
    act(() => answers.get('m-3')?.(new Map()));
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
    expect(screen.getByText(/Awaiting confirmation/)).toBeInTheDocument();
    expect(reportButton()).not.toBeInTheDocument();
  });
});

describe('an open report form on Your night', () => {
  const TEXT = 'Riders won 2-0';
  /** A verified match, the form open, and a report typed into it. */
  const typeReport = async () => {
    const user = userEvent.setup();
    const page = setUp('2026-12-10');
    await user.click(await findReport());
    await screen.findByRole('dialog', { name: 'Report Match Score' });
    await user.type(screen.getByPlaceholderText('Enter your name'), 'Sam');
    await user.type(screen.getByPlaceholderText(/^e\.g\., Team Alpha beat/), TEXT);
    return { ...page, user };
  };
  const send = () => screen.getByRole('button', { name: 'Submit Report' });
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  const expectKept = () => {
    expect(league.send).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue(TEXT)).toBeInTheDocument();
  };

  it('sends one report when nothing changed, and gives the focus back', async () => {
    const { user } = await typeReport();
    league.ownPending.mockResolvedValue(['m-10']);
    await user.dblClick(send());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(league.send).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Send correction/ })).toHaveFocus()
    );
  });

  it('says that a result came while it is open, and leaves only the way to the games', async () => {
    const { client } = await typeReport();
    league.progress.mockResolvedValue(new Map([['m-10', DECIDED]]));
    league.status.mockResolvedValue({ match: ROW, isDecided: true });
    await act(() => client.refetchQueries());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Live scoring already has a result for this match. It waits for the league to confirm it. Your report was not sent.'
    );
    expect(screen.getByRole('link', { name: 'View games' })).toHaveAttribute(
      'href',
      '/matches/m-10/live'
    );
    expect(screen.queryByRole('button', { name: 'Submit Report' })).not.toBeInTheDocument();
    expectKept();
  });

  // The page still holds the old answer: only the read at the moment of sending knows.
  it.each(['the button', 'Enter'])('sends nothing when a result came unseen (%s)', async (by) => {
    const { user } = await typeReport();
    league.status.mockResolvedValue({ match: ROW, isDecided: true });
    if (by === 'Enter') await user.type(screen.getByPlaceholderText('Enter your name'), '{Enter}');
    else await user.click(send());

    expect(await screen.findByRole('alert')).toHaveTextContent('already has a result');
    expectKept();
  });

  it.each([
    ['an official result', { match: { ...ROW, iscompleted: true }, isDecided: true }, /official/],
    ['a removed match', { match: null, isDecided: false }, /changed on the schedule/],
    [
      'a postponement',
      { match: { ...ROW, status: 'postponed' }, isDecided: false },
      /postponed now/,
    ],
    ['a cancellation', { match: { ...ROW, status: 'canceled' }, isDecided: false }, /canceled now/],
    [
      'a new date still to come',
      { match: { ...ROW, date: '2026-12-25T00:00:00.000Z' }, isDecided: false },
      /changed on/,
    ],
    ['another opponent', { match: { ...ROW, team2_id: 'x' }, isDecided: false }, /changed on/],
  ])('sends nothing after %s', async (_case, now, words) => {
    const { user } = await typeReport();
    league.status.mockResolvedValue(now);
    await user.click(send());
    expect(await screen.findByRole('alert')).toHaveTextContent(words);
    expectKept();
  });

  // The answer got lost, not always the report. The league may hold it.
  it.each([
    [
      'a lost answer',
      new DatabaseError('no answer'),
      /We couldn’t confirm that your report arrived/,
    ],
    ['a refusal', new Error('This match has an official result.'), /Your report was not sent/],
  ])(
    'says what is known of the report when a result comes after %s',
    async (_case, error, words) => {
      const { user } = await typeReport();
      league.send.mockImplementationOnce(() => {
        league.status.mockResolvedValue({ match: { ...ROW, iscompleted: true }, isDecided: true });
        return Promise.reject(error);
      });
      await user.click(send());
      expect(await screen.findByRole('alert')).toHaveTextContent(words);
      expect(screen.getByDisplayValue(TEXT)).toBeInTheDocument();
    }
  );

  it('does not call a lost report unsent when the next check fails', async () => {
    const { user } = await typeReport();
    league.send.mockRejectedValueOnce(new DatabaseError('no answer'));
    await user.click(send());
    await waitFor(() => expect(league.send).toHaveBeenCalledTimes(1));
    await settle();
    league.status.mockRejectedValueOnce(new Error('offline'));
    await user.click(send());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('We couldn’t check this match for a result.');
    expect(alert).toHaveTextContent('We couldn’t confirm that your report arrived.');
    expect(alert).not.toHaveTextContent('not sent');
    expect(league.send).toHaveBeenCalledTimes(1);
  });

  it('stays open with its text when the match leaves the page', async () => {
    const page = await typeReport();
    league.status.mockResolvedValue({ match: null, isDecided: false });
    page.show('2026-12-10', []);
    await act(() => page.client.refetchQueries());
    expect(await screen.findByRole('alert')).toHaveTextContent('changed on the schedule');
    expectKept();
  });

  it('sends nothing after the reader left the team, also during the last check', async () => {
    const { user, show } = await typeReport();
    let answer: (value: unknown) => void = () => undefined;
    league.status.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    await user.click(send());
    expect(screen.getByRole('status')).toHaveTextContent('Checking this match.');
    league.membership.value = null;
    show('2026-12-10');
    act(() => answer({ match: ROW, isDecided: false }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You can’t report for this team');
    expectKept();
  });

  it('asks before it sends the text as a correction of another report', async () => {
    const { user, client } = await typeReport();
    league.ownPending.mockResolvedValue(['m-10']);
    await act(() => client.refetchQueries());
    expect(await screen.findByRole('alert')).toHaveTextContent('You already sent a report');
    expectKept();

    await user.click(screen.getByRole('button', { name: 'Send it as a correction' }));
    expect(screen.getByRole('dialog', { name: 'Send a correction' })).toBeInTheDocument();
    expectKept();
    await user.click(send());
    await waitFor(() => expect(league.send).toHaveBeenCalledTimes(1));
  });

  it('sends nothing when the check fails, and works on the next press', async () => {
    const { user } = await typeReport();
    league.status.mockRejectedValueOnce(new Error('offline'));
    await user.click(send());
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t check this match');
    expectKept();
    await user.click(send());
    await waitFor(() => expect(league.send).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['sends it once', false, 1],
    ['sends nothing after a result that came meanwhile', true, 0],
  ])('waits for a signal, then checks again and %s', async (_case, isDecided, sent) => {
    const { user } = await typeReport();
    onlineManager.setOnline(false);
    try {
      await user.click(send());
      await settle();
      expect(screen.getByRole('status')).toHaveTextContent('Offline. Report not sent.');
      expect(screen.getByRole('button', { name: 'Waiting for signal' })).toHaveFocus();
      expect(league.send).not.toHaveBeenCalled();
      league.status.mockResolvedValue({ match: ROW, isDecided });
    } finally {
      act(() => onlineManager.setOnline(true));
    }
    if (isDecided) {
      expect(await screen.findByRole('alert')).toHaveTextContent('already has a result');
      expectKept();
    } else {
      await waitFor(() => expect(league.send).toHaveBeenCalled());
    }
    await settle();
    expect(league.send).toHaveBeenCalledTimes(sent);
  });
});

describe('a report that waits for a signal', () => {
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  const reconnect = async () => {
    act(() => onlineManager.setOnline(true));
    await settle();
  };
  afterEach(() => act(() => onlineManager.setOnline(true)));
  const message = () => screen.getByPlaceholderText(/^e\.g\., Team Alpha beat/);
  const button = (name: string) => screen.getByRole('button', { name });
  const sentTexts = () =>
    league.send.mock.calls.map(([report]) => (report as { message: string }).message);
  /** 2-0 typed and submitted without a signal. */
  const submitOffline = async () => {
    const user = userEvent.setup();
    const page = setUp('2026-12-10');
    await user.click(await findReport());
    await screen.findByRole('dialog', { name: 'Report Match Score' });
    await user.type(screen.getByPlaceholderText('Enter your name'), 'Sam');
    await user.type(message(), 'Riders won 2-0');
    act(() => onlineManager.setOnline(false));
    await user.click(button('Submit Report'));
    await settle();
    return { ...page, user };
  };

  it('is dropped by an edit, and only a new press sends the new text', async () => {
    const { user } = await submitOffline();
    await user.type(message(), '{Backspace}1');
    expect(screen.getByRole('status')).toHaveTextContent('You changed the report');
    await reconnect();
    expect(league.send).not.toHaveBeenCalled();
    expect(message()).toHaveValue('Riders won 2-1');

    await user.click(button('Submit Report'));
    await waitFor(() => expect(sentTexts()).toEqual(['Riders won 2-1']));
    await settle();
    expect(league.send).toHaveBeenCalledTimes(1);
  });

  it.each(['Enter your name', 'e.g., Team Alpha'])('is dropped by an edit of "%s"', async (box) => {
    const { user } = await submitOffline();
    await user.type(screen.getByPlaceholderText(box), 'x');
    await reconnect();
    expect(league.send).not.toHaveBeenCalled();
  });

  it('is dropped by Stop waiting, which keeps the text and the focus in the form', async () => {
    const { user } = await submitOffline();
    // Cancel takes its place: the second half of a double tap must not close the form.
    await user.dblClick(button('Stop waiting'));
    expect(screen.getByRole('status')).toHaveTextContent('Stopped. Report not sent.');
    await reconnect();
    expect(league.send).not.toHaveBeenCalled();
    expect(message()).toHaveValue('Riders won 2-0');
  });

  it('is dropped when the form closes', async () => {
    const { user } = await submitOffline();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await reconnect();
    expect(league.send).not.toHaveBeenCalled();
  });

  it('takes no second press while it waits', async () => {
    const { user } = await submitOffline();
    await user.dblClick(button('Waiting for signal'));
    await user.type(screen.getByPlaceholderText('Enter your name'), '{Enter}');
    await reconnect();
    await waitFor(() => expect(sentTexts()).toEqual(['Riders won 2-0']));
  });

  it('locks the fields once it is on its way', async () => {
    let finish: (value: boolean) => void = () => undefined;
    league.send.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { user } = await submitOffline();
    await reconnect();
    await waitFor(() => expect(button('Sending...')).toBeInTheDocument());
    await user.type(message(), '1');
    expect(message()).toHaveValue('Riders won 2-0');
    expect(button('Cancel')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: 'Stop waiting' })).not.toBeInTheDocument();
    act(() => finish(true));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('reads the match again when the league refuses the report', async () => {
    const { user } = await submitOffline();
    await user.click(button('Stop waiting'));
    expect(button('Submit Report')).toHaveFocus();
    act(() => onlineManager.setOnline(true));
    league.send.mockImplementation(() => {
      league.status.mockResolvedValue({ match: { ...ROW, iscompleted: true }, isDecided: false });
      return Promise.reject(new Error('refused'));
    });
    await user.click(button('Submit Report'));
    expect(await screen.findByRole('alert')).toHaveTextContent('official result');
    expect(message()).toHaveValue('Riders won 2-0');
  });
});

describe('one coloured action on Your night at the 16-hour line', () => {
  // 7:00 PM and 8:30 PM on December 17. The first turns 16 hours old at 11:00 AM.
  const second = match('m-17b', '2026-12-18T01:30:00.000Z', 'Corn Stars');
  const coloured = () => [
    ...screen.queryAllByRole('link').filter((link) => link.className.includes('bg-paper-orange')),
    ...screen
      .queryAllByRole('button', { name: /^Report final/ })
      .filter((button) => !/\bborder-input\b|bg-background/.test(button.className)),
  ];
  const settleReads = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  const at = async (time: string, matches = [bandits, second]) => {
    vi.setSystemTime(new Date(time));
    setUp('2026-12-17', matches);
    await waitFor(() => expect(screen.queryByText(/Checking score/)).not.toBeInTheDocument());
    await settleReads();
  };

  it.each([
    ['15h59', '2026-12-18T15:59:00.000Z', 'Score match, Rail Riders vs Bag Bandits'],
    ['16h00', '2026-12-18T16:00:00.000Z', 'Score match, Rail Riders vs Corn Stars'],
    ['16h01', '2026-12-18T16:01:00.000Z', 'Score match, Rail Riders vs Corn Stars'],
  ])('is the next match to play (%s)', async (_label, time, name) => {
    await at(time);
    expect(coloured()).toHaveLength(1);
    expect(coloured()[0]).toHaveAccessibleName(name);
  });

  it('is Resume while a match is in play, and the report stays an outline', async () => {
    league.progress.mockResolvedValue(new Map([['m-17b', { isDecided: false, gameWins: {} }]]));
    await at('2026-12-18T16:01:00.000Z');
    expect(coloured()).toHaveLength(1);
    expect(coloured()[0]).toHaveAccessibleName('Resume live scoring, Rail Riders vs Corn Stars');
    expect(reportButton()).toBeEnabled();
  });

  it('is the owed report when nothing else is left to do', async () => {
    await at('2026-12-18T16:01:00.000Z', [bandits]);
    expect(coloured()).toEqual([reportButton()]);
  });
});
