import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { useSeasonPhase } from '@/hooks/scheduling/useSeasonPhase';
import { fetchRecordBookSource } from '@/services/history/RecordBookService';
import type { Team } from '@/types';
import type { RecordBookSource } from '@/utils/history/recordBook';

import { NoPairYet } from '../NoPairYet';

vi.mock('@/services/history/RecordBookService', () => ({ fetchRecordBookSource: vi.fn() }));
vi.mock('@/hooks/scheduling/useSeasonPhase', () => ({ useSeasonPhase: vi.fn() }));

const NAMES = { hawks: 'Harbor Hawks', owls: 'Quarry Owls', foxes: 'Mill Street Foxes' };
type Id = keyof typeof NAMES;
const listed = (...ids: Id[]): Team[] => ids.map((id) => ({ id, name: NAMES[id] }) as Team);

const results = (one: Id, two: Id, winners: (Id | null)[]) =>
  winners.map((winnerId, index) => ({
    id: `${one}-${two}-${index}`,
    seasonId: 'fall',
    date: '2025-09-10T23:00:00Z',
    team1Id: one,
    team2Id: two,
    winnerId,
    isLevel: winnerId === null,
  }));
const wins = (id: Id, count: number) => Array.from({ length: count }, () => id);

const SOURCE: RecordBookSource = {
  seasons: [
    {
      id: 'fall',
      name: 'Fall 2025',
      startDate: '2025-09-04',
      endDate: '2025-11-20',
      isActive: false,
      playoffsActive: false,
    },
  ],
  teams: Object.entries(NAMES).map(([id, name]) => ({ id, name, logoUrl: null })),
  seasonStats: Object.keys(NAMES).map((teamId) => ({
    teamId,
    seasonId: 'fall',
    divisionName: 'Competitive',
    champion: false,
    powerScore: null,
    matchWins: 0,
    matchLosses: 0,
    gameWins: 0,
    gameLosses: 0,
  })),
  regularMatches: [
    // The closest: 7-7 and one tie. Then 7-5.
    ...results('hawks', 'owls', [...wins('hawks', 7), ...wins('owls', 7), null]),
    ...results('foxes', 'owls', [...wins('foxes', 7), ...wins('owls', 5)]),
  ],
  playoffMatches: [],
  brackets: [],
};

const renderWith = (teams: Team[], source?: RecordBookSource) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (source) client.setQueryData(['record-book'], source, { updatedAt: 1 });
  const view = render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <NoPairYet teams={teams} />
      </QueryClientProvider>
    </MemoryRouter>
  );
  return { client, ...view };
};

const setPhase = (phase: 'between' | 'season' | 'unknown') =>
  vi.mocked(useSeasonPhase).mockReturnValue({
    phase,
    activeStart: null,
    nextStart: null,
    isLoading: false,
  });

describe('Compare with no team chosen', () => {
  // The rivalry ticket comes from the edition's own chunk. Its first import takes longer than a
  // `findBy` waits on a busy machine, so it is loaded before the clock of a test starts.
  beforeAll(async () => {
    await import('@/components/insights/offseason/OffseasonEdition');
  });
  beforeEach(() => setPhase('between'));

  it('shows the closest rivalry when the results are already here, ties apart', async () => {
    renderWith(listed('hawks', 'owls', 'foxes'), SOURCE);

    expect(await screen.findByRole('link')).toHaveAccessibleName(
      'Harbor Hawks 7–7 Quarry Owls 14 decisions · 1 tie Compare'
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '/compare?team1=hawks&team2=owls');
    expect(screen.queryByText(/Pick two teams/)).not.toBeInTheDocument();
  });

  it('never asks for the results itself, not even to renew old ones', async () => {
    renderWith(listed('hawks', 'owls')).unmount();
    renderWith(listed('hawks', 'owls'), SOURCE);
    await screen.findByText('Closest rivalry');

    expect(fetchRecordBookSource).not.toHaveBeenCalled();
  });

  it('shows the rivalry when a read that another page started comes in', async () => {
    const client = renderWith(listed('hawks', 'owls')).client;
    expect(screen.getByText(/Pick two teams/)).toBeInTheDocument();

    act(() => {
      client.setQueryData(['record-book'], SOURCE);
    });
    expect(await screen.findByText('Closest rivalry')).toBeInTheDocument();
    expect(fetchRecordBookSource).not.toHaveBeenCalled();
  });

  it('passes over a rivalry with a team the page cannot offer (Hidden)', async () => {
    renderWith(listed('owls', 'foxes'), SOURCE);

    expect(await screen.findByRole('link')).toHaveAttribute(
      'href',
      '/compare?team1=foxes&team2=owls'
    );
    expect(screen.queryByText('Harbor Hawks')).not.toBeInTheDocument();
  });

  it('says one line, and links to Insights, when the results are not here', () => {
    renderWith(listed('hawks', 'owls'));

    expect(screen.getByText('Pick two teams to see how they match up.')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/insights#rivalries');
  });

  it.each(['season', 'unknown'] as const)(
    'leaves the link out when Insights has no rivalries (%s)',
    (phase) => {
      setPhase(phase);
      renderWith(listed('hawks', 'owls'));

      expect(screen.getByText('Pick two teams to see how they match up.')).toBeInTheDocument();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    }
  );

  it('says the line alone when the results hold no rivalry to show', async () => {
    renderWith(listed('hawks', 'foxes'), SOURCE);

    expect(await screen.findByText('Pick two teams to see how they match up.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
