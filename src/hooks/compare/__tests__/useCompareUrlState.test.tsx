import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { Team } from '@/types';

import { useCompareUrlState } from '../useCompareUrlState';

const TEAMS: Team[] = [
  { id: 'a', name: 'Aces', logoUrl: null },
  { id: 'b', name: 'Bombers', logoUrl: null },
  { id: 'c', name: 'Cuzzos', logoUrl: null },
];

const Page: React.FC<{ teams?: Team[] }> = ({ teams = TEAMS }) => {
  const { team1, team2, setTeam1, setTeam2, swapTeams } = useCompareUrlState(teams);
  return (
    <div>
      <p data-testid="pair">{`${team1?.name ?? '-'} / ${team2?.name ?? '-'}`}</p>
      <button type="button" onClick={swapTeams}>
        Swap
      </button>
      <button type="button" onClick={() => setTeam1(TEAMS[2])}>
        Cuzzos on the left
      </button>
      <button type="button" onClick={() => setTeam2(TEAMS[1])}>
        Bombers on the right
      </button>
    </div>
  );
};

/** The teams are there on the first render, as they are when Back opens the page again. */
const open = (entries: string[], teams?: Team[]) => {
  const router = createMemoryRouter(
    [
      { path: '/compare', element: <Page teams={teams} /> },
      { path: '*', element: <p>Another page</p> },
    ],
    { initialEntries: entries }
  );
  const writes: string[] = [];
  router.subscribe(({ historyAction }) => writes.push(historyAction));
  render(<RouterProvider router={router} />);
  const address = () => router.state.location.pathname + router.state.location.search;
  return { router, writes, address };
};

const pair = () => screen.getByTestId('pair').textContent;

describe('useCompareUrlState', () => {
  // Audit 1933: with the teams already loaded, the address was emptied and then
  // written back and forth until React stopped the page (error 185).
  it.each([
    ['a direct link', ['/compare?team1=a&team2=b']],
    ['a link from Insights', ['/insights', '/compare?team1=a&team2=b']],
  ])('keeps both teams through Back and Forward, twice, after %s', async (_name, entries) => {
    const { router, writes, address } = open(entries);
    expect(pair()).toBe('Aces / Bombers');

    for (let round = 0; round < 2; round += 1) {
      await act(() => router.navigate('/teams/b'));
      expect(screen.getByText('Another page')).toBeInTheDocument();
      await act(() => router.navigate(-1));
      expect(pair()).toBe('Aces / Bombers');
      expect(address()).toBe('/compare?team1=a&team2=b');
      await act(() => router.navigate(1));
      expect(screen.getByText('Another page')).toBeInTheDocument();
      await act(() => router.navigate(-1));
      expect(pair()).toBe('Aces / Bombers');
    }

    // The page itself wrote nothing: no lost ids and no extra history entry.
    expect(writes).not.toContain('REPLACE');
  });

  it('keeps a picked and swapped pair on Back', async () => {
    const user = userEvent.setup();
    const { router, address } = open(['/compare?team1=a&team2=b']);

    await user.click(screen.getByRole('button', { name: 'Cuzzos on the left' }));
    await user.click(screen.getByRole('button', { name: 'Swap' }));
    await waitFor(() => expect(pair()).toBe('Bombers / Cuzzos'));
    expect(address()).toBe('/compare?team1=b&team2=c');

    await act(() => router.navigate('/stats'));
    await act(() => router.navigate(-1));
    expect(pair()).toBe('Bombers / Cuzzos');
    expect(address()).toBe('/compare?team1=b&team2=c');
  });

  it.each([
    ['a team that is not in the list', '/compare?team1=a&team2=hidden', '/compare?team1=a'],
    ['one team on both sides', '/compare?team1=a&team2=a', '/compare?team1=a'],
    ['no known team at all', '/compare?team1=x&team2=y', '/compare'],
  ])('tidies an address with %s once', async (_name, from, to) => {
    const { writes, address } = open([from]);

    await waitFor(() => expect(address()).toBe(to));
    expect(writes.filter((action) => action === 'REPLACE').length).toBe(1);
  });

  it('opens the match list for the pair of the link only', async () => {
    const user = userEvent.setup();
    const { address } = open(['/compare?team1=a&team2=b&matches=all&match=m1']);
    expect(address()).toBe('/compare?team1=a&team2=b&matches=all&match=m1');

    await user.click(screen.getByRole('button', { name: 'Cuzzos on the left' }));
    await waitFor(() => expect(address()).toBe('/compare?team1=c&team2=b'));
  });

  it('leaves the address alone until there are teams to check it against', () => {
    const { address } = open(['/compare?team1=a&team2=b'], []);

    expect(pair()).toBe('- / -');
    expect(address()).toBe('/compare?team1=a&team2=b');
  });

  it('keeps the rest of the address, and a lone right side', async () => {
    const user = userEvent.setup();
    const { address } = open(['/compare?from=insights']);

    await user.click(screen.getByRole('button', { name: 'Bombers on the right' }));
    await waitFor(() => expect(address()).toBe('/compare?from=insights&team2=b'));
    expect(pair()).toBe('- / Bombers');
  });
});
