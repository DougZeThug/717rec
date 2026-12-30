import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { SeriesTicket } from '@/components/compare/SeriesTicket';
import type { TeamComparisonSide } from '@/hooks/useTeamComparison';

vi.mock('@/components/stats/OpponentHistoryModal', () => ({
  OpponentHistoryModal: ({
    onClose,
    opener,
    hasOwnAddress,
    linkedMatch,
    ...props
  }: {
    onClose: () => void;
    opener?: HTMLElement | null;
    hasOwnAddress?: boolean;
    linkedMatch?: string | null;
    teamId: string;
    teamName: string;
    opponentId: string;
    opponentName: string;
  }) => (
    <div role="dialog">
      {[props.teamId, props.teamName, props.opponentId, props.opponentName].join(' ')}
      <p>Opened by {opener?.textContent}</p>
      {hasOwnAddress && <p>In the address</p>}
      {linkedMatch && <p>Points at {linkedMatch}</p>}
      <button type="button" onClick={onClose}>
        Close
      </button>
    </div>
  ),
}));

type Series = NonNullable<React.ComponentProps<typeof SeriesTicket>['series']>;

const side = (name: string): TeamComparisonSide => ({
  id: `id-${name}`,
  name,
  logoUrl: null,
  totals: null,
  percentiles: null,
  winPct: 0,
  gameWinPct: 0,
});

const series = (overrides: Partial<Series> = {}): Series => ({
  team1Wins: 7,
  team2Wins: 7,
  gameWins1: 18,
  gameWins2: 16,
  lastMet: { date: '2026-10-22T23:30:00+00:00' },
  isFirstMeeting: false,
  ...overrides,
});

const renderTicket = (value: Series | null, names: [string, string] = ['Alpha', 'Beta']) =>
  render(<SeriesTicket team1={side(names[0])} team2={side(names[1])} series={value} />, {
    wrapper: MemoryRouter,
  });

const title = () => screen.getByRole('heading', { level: 2 }).textContent;

describe('SeriesTicket', () => {
  it.each([
    [7, 7, 'Series tied'],
    [7, 5, 'Alpha leads the series'],
    [2, 9, 'Beta leads the series'],
  ])('names the state of a %i-%i series', (team1Wins, team2Wins, heading) => {
    renderTicket(series({ team1Wins, team2Wins }));

    expect(title()).toBe(heading);
    expect(screen.getByText(`${team1Wins}–${team2Wins}`)).toBeInTheDocument();
  });

  it('prints the matches, the games, the month they last met, and what is counted', () => {
    renderTicket(series());

    expect(screen.getByText('14 decided matches')).toBeInTheDocument();
    expect(screen.getByText('Games 18–16')).toBeInTheDocument();
    // No day: for a playoff match the stored day is the day its row was made.
    expect(screen.getByText('Last met October 2026')).toBeInTheDocument();
    expect(screen.getByText('Playoffs included.')).toBeInTheDocument();
  });

  it('links each side to its team page', () => {
    renderTicket(series());

    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute('href', '/teams/id-Alpha');
    expect(screen.getByRole('link', { name: 'Beta' })).toHaveAttribute('href', '/teams/id-Beta');
  });

  it('opens the match list from the number of matches', async () => {
    renderTicket(series());
    const button = screen.getByRole('button', { name: '14 decided matches' });
    // jsdom does no layout: the class gives the 44px tap area.
    expect(button).toHaveClass('hit-area-44');

    await userEvent.click(button);
    expect(await screen.findByRole('dialog')).toHaveTextContent('id-Alpha Alpha id-Beta Beta');
    // The list gives focus back to this button on close.
    expect(screen.getByText('Opened by 14 decided matches')).toBeInTheDocument();
    expect(screen.queryByText('In the address')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the match list at once from a link to the matches, and closes to plain Compare', async () => {
    const router = createMemoryRouter(
      [
        {
          path: '/compare',
          element: <SeriesTicket team1={side('Alpha')} team2={side('Beta')} series={series()} />,
        },
      ],
      { initialEntries: ['/insights', '/compare?team1=a&team2=b&matches=all&match=m1'] }
    );
    render(<RouterProvider router={router} />);

    expect(await screen.findByRole('dialog')).toHaveTextContent('id-Alpha Alpha id-Beta Beta');
    expect(screen.getByText('Opened by 14 decided matches')).toBeInTheDocument();
    expect(screen.getByText('In the address')).toBeInTheDocument();
    expect(screen.getByText('Points at m1')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // The pair stays, and Back still leaves for Insights: no extra history entry.
    expect(router.state.location.search).toBe('?team1=a&team2=b');
    expect(router.state.historyAction).toBe('REPLACE');

    // The button works as it always did.
    await userEvent.click(screen.getByRole('button', { name: '14 decided matches' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText('In the address')).not.toBeInTheDocument();
    expect(router.state.location.search).toBe('?team1=a&team2=b');
  });

  const undecided = series({ team1Wins: 0, team2Wins: 0, lastMet: null });
  it.each([
    // The list has its own message and Try again; the ticket has none.
    ['opens the list when the series could not be read', null, '', 1],
    ['opens no list for two teams that never met', undecided, '', 0],
    ['opens the list at a tie between teams with no decided match', undecided, '&match=m1', 1],
  ])('%s, from such a link', async (_name, value, match, dialogs) => {
    render(
      <MemoryRouter initialEntries={[`/compare?team1=a&team2=b&matches=all${match}`]}>
        <SeriesTicket team1={side('Alpha')} team2={side('Beta')} series={value} />
      </MemoryRouter>
    );
    await vi.waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(dialogs));
  });

  // 8:30 PM on October 31 in the league is already November in UTC.
  it('reads the month in league time', () => {
    renderTicket(series({ lastMet: { date: '2026-11-01T00:30:00+00:00' } }));

    expect(screen.getByText('Last met October 2026')).toBeInTheDocument();
  });

  it('names the season when the teams last met in the playoffs', () => {
    renderTicket(series({ lastMet: { playoffSeason: 'Fall 2026' } }));

    expect(screen.getByText('Last met Fall 2026 playoffs')).toBeInTheDocument();
  });

  it('leaves the month out when no date is stored, and says one match as one', () => {
    renderTicket(series({ team1Wins: 1, team2Wins: 0, lastMet: null }));

    expect(screen.getByText('1 decided match')).toBeInTheDocument();
    expect(screen.queryByText(/Last met/)).not.toBeInTheDocument();
  });

  // The printed "7–5" read aloud is two numbers with no owner, so it is hidden
  // and each team is followed by its own wins.
  it('is spoken as team, wins, team, wins', () => {
    const { container } = renderTicket(series({ team1Wins: 7, team2Wins: 1 }));

    const spoken = [...container.querySelectorAll('h2, h3, a ~ p, p[aria-hidden]')]
      .filter((part) => !part.closest('[aria-hidden]'))
      .map((part) => part.textContent);
    expect(spoken).toEqual(['Alpha leads the series', 'Alpha', '7 wins', 'Beta', '1 win']);
    expect(screen.getByText('7–1')).toHaveAttribute('aria-hidden', 'true');
  });

  it('prints "vs" for two teams with no decided match', () => {
    renderTicket(series({ team1Wins: 0, team2Wins: 0, isFirstMeeting: true, lastMet: null }));

    expect(title()).toBe('No series yet');
    expect(screen.getByText('vs')).toBeInTheDocument();
    expect(screen.getByText('No decided matches between these teams yet.')).toBeInTheDocument();
    expect(screen.queryByText(/wins|Games|Playoffs included/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  // "We could not read it" and "they have never played" are different claims.
  it('says it does not know when the record could not be read', () => {
    renderTicket(null);

    expect(title()).toBe('Series not loaded');
    expect(screen.getByText('vs')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This record could not be loaded. It does not mean the teams have never played.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/No decided matches/)).not.toBeInTheDocument();
  });

  // jsdom does no layout, so this pins the classes. A long name was cut to
  // "Fake..." at 320px, and one long word ran over the other team's name.
  it('lets a long name wrap inside its own side', () => {
    const long = 'Fake Team Golf Supercalifragilistic Edition';
    renderTicket(series(), [long, 'Beta']);

    const name = screen.getByRole('heading', { level: 3, name: long });
    expect(name).toHaveClass('[overflow-wrap:anywhere]', 'max-w-full');
    expect(name.closest('.min-w-0')).not.toBeNull();
  });

  // The name is printed under the logo, so the initials stay silent.
  it('draws a team with no logo as its initials, unread', () => {
    renderTicket(series(), ['Rail Riders', 'Offdogs']);

    expect(screen.getByText('RR').closest('[aria-hidden="true"]')).not.toBeNull();
    expect(screen.getByText('OF').closest('[aria-hidden="true"]')).not.toBeNull();
  });
});
