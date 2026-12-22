import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Home on league night, with the real chain from the two Home sections down to
 * the services: useMyNextMatch, useTeamMatches and useTeamMembership. Only the
 * services, the signed-in user and the two drawn cards are stand-ins.
 *
 * A member's own owed match has its Score action in Your matches, so Pending
 * Scores leaves it out. A failed background refresh used to count as a failed
 * load: Pending Scores then hid nothing and the same match showed two Score
 * actions on one page.
 */

const mocks = vi.hoisted(() => ({
  fetchTeamMembership: vi.fn(),
  fetchTeamMatchesData: vi.fn(),
}));

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: { id: 'user-1' } }),
}));
vi.mock('@/services/teams/TeamFetchService', () => ({
  fetchTeamMembership: mocks.fetchTeamMembership,
  fetchAvailableTeams: vi.fn(),
  joinTeamMembership: vi.fn(),
  leaveTeamMembership: vi.fn(),
}));
vi.mock('@/services/matches/MatchReadService', () => ({
  fetchTeamMatchesData: mocks.fetchTeamMatchesData,
}));
// Two matches wait for a score: the member's own, and another team's.
vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => ({
    matches: [{ id: 'm-own' }, { id: 'm-other' }],
    isLoading: false,
    failedToLoad: false,
    refetch: () => Promise.resolve(),
  }),
}));
// The cards have their own tests. These stand-ins say what they were given.
vi.mock('@/components/home/PendingScoresCard', () => ({
  default: ({ hiddenMatchIds }: { hiddenMatchIds?: ReadonlySet<string> }) => (
    <p data-testid="pending-scores-left-out">{[...(hiddenMatchIds ?? [])].join(',')}</p>
  ),
}));
vi.mock('@/components/home/MyMatchesSection', () => ({
  default: ({ overdueMatches, matches }: { overdueMatches: unknown[]; matches: unknown[] }) => (
    <p>Your matches card ({matches.length + overdueMatches.length})</p>
  ),
  OffSeasonCareerLine: () => <p>Off-season line</p>,
}));

import { MyNextMatchSection, PendingScoresSection } from '@/components/home/IndexSections';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Rail Riders' match from three nights ago, still owed a score. */
const ownOwedMatchRow = () => ({
  id: 'm-own',
  team1_id: 'team-me',
  team2_id: 'team-x',
  team1_score: null,
  team2_score: null,
  date: new Date(Date.now() - 3 * DAY_MS).toISOString(),
  location: null,
  iscompleted: false,
  winner_id: null,
  loser_id: null,
  round_number: 8,
  position: null,
  bracket_id: null,
  match_type: 'regular',
  next_match_id: null,
  next_loser_match_id: null,
  best_of: 3,
  created_at: '2026-09-01T00:00:00Z',
  team1_game_wins: null,
  team2_game_wins: null,
  team1: { id: 'team-me', name: 'Rail Riders' },
  team2: { id: 'team-x', name: 'Pin Pals' },
});

const membership = {
  team_id: 'team-me',
  is_approved: true,
  team: { name: 'Rail Riders', logoUrl: null, imageUrl: null },
};

const renderHome = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MyNextMatchSection />
      <PendingScoresSection />
    </QueryClientProvider>
  );
  return queryClient;
};

describe('Home after a failed background refresh', () => {
  beforeEach(() => {
    mocks.fetchTeamMembership.mockResolvedValue(membership);
    mocks.fetchTeamMatchesData.mockResolvedValue([ownOwedMatchRow()]);
  });

  it('keeps one Score action for the owed match and says nothing failed', async () => {
    const queryClient = renderHome();

    // First load: the owed match is on Your matches, so Pending Scores leaves it out.
    expect(await screen.findByText('Your matches card (1)')).toBeInTheDocument();
    expect(await screen.findByTestId('pending-scores-left-out')).toHaveTextContent(/^m-own$/u);

    // Then the signal drops and the refresh of both reads fails.
    mocks.fetchTeamMembership.mockRejectedValue(new Error('Failed to fetch'));
    mocks.fetchTeamMatchesData.mockRejectedValue(new Error('Failed to fetch'));
    await act(async () => {
      await queryClient.refetchQueries();
    });
    await waitFor(() => {
      expect(queryClient.getQueryState(['team-membership', 'user-1'])?.status).toBe('error');
      expect(queryClient.getQueryState(['team-matches', 'team-me'])?.status).toBe('error');
    });

    expect(screen.getByText('Your matches card (1)')).toBeInTheDocument();
    expect(screen.queryByText(/couldn’t load/u)).not.toBeInTheDocument();
    // Still left out of Pending Scores: one Score action for the match, not two.
    expect(screen.getByTestId('pending-scores-left-out')).toHaveTextContent(/^m-own$/u);
  });

  it('still says Your matches could not load when the first load fails', async () => {
    mocks.fetchTeamMatchesData.mockRejectedValue(new Error('Failed to fetch'));
    renderHome();

    expect(await screen.findByText('Your matches couldn’t load.')).toBeInTheDocument();
    // Nothing loaded, so Pending Scores leaves nothing out.
    expect(screen.getByTestId('pending-scores-left-out')).toHaveTextContent(/^$/u);
  });
});
