import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';

import type { MatchWithOpponent } from '../myMatchesTypes';

type CardRow = MatchWithOpponent;

const visitorCard = () => ({
  isLoading: false,
  isError: false,
  hasTeamMembership: false,
  myTeam: null as { id: string; name: string; logoUrl: null } | null,
  matches: [] as CardRow[],
  overdueMatches: [] as CardRow[],
});

const mocks = vi.hoisted(() => ({
  hook: {
    matches: [] as { id: string }[],
    isLoading: false,
    failedToLoad: false,
    refetch: vi.fn(() => Promise.resolve()),
  },
  card: null as unknown,
}));

vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => mocks.hook,
}));
vi.mock('@/hooks/useMyNextMatch', () => ({ useMyNextMatch: () => mocks.card }));
// The card itself is covered by its own tests. This stand-in lists what it
// was told to leave out.
vi.mock('@/components/home/PendingScoresCard', () => ({
  default: ({ hiddenMatchIds }: { hiddenMatchIds?: ReadonlySet<string> }) => (
    <div data-testid="pending-scores-card">{[...(hiddenMatchIds ?? [])].join(',')}</div>
  ),
}));

import { PendingScoresSection } from '../IndexSections';
import { ownScoreActionIds } from '../ownScoreActions';

const MY_TEAM = { id: 'team-me', name: 'Rail Riders', logoUrl: null };
const row = (id: string, overrides: Partial<Match> = {}): CardRow => ({
  match: { id, team1Id: 'team-me', team2Id: 'team-x', iscompleted: false, ...overrides } as Match,
  opponent: { id: 'team-x', name: 'Pin Pals', logoUrl: null },
  weekNumber: 8,
});
const memberCard = (overrides: Partial<ReturnType<typeof visitorCard>> = {}) => ({
  ...visitorCard(),
  hasTeamMembership: true,
  myTeam: MY_TEAM,
  ...overrides,
});

describe('PendingScoresSection', () => {
  beforeEach(() => {
    mocks.hook = {
      matches: [],
      isLoading: false,
      failedToLoad: false,
      refetch: vi.fn(() => Promise.resolve()),
    };
    mocks.card = visitorCard();
  });

  it('shows the card when there are matches waiting for a score', () => {
    mocks.hook.matches = [{ id: 'm1' }];
    render(<PendingScoresSection />);
    expect(screen.getByTestId('pending-scores-card')).toBeInTheDocument();
  });

  it('draws nothing when no match is waiting', () => {
    const { container } = render(<PendingScoresSection />);
    expect(container).toBeEmptyDOMElement();
  });

  // It used to hide on a failed load too, so a dropped connection looked like
  // a week with nothing to report.
  it('says the section could not load, and Try again reads again', async () => {
    mocks.hook.failedToLoad = true;
    render(<PendingScoresSection />);

    // One quiet line (polite), not an alert.
    expect(screen.getByRole('status')).toHaveTextContent('Pending scores couldn’t load.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(mocks.hook.refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pending-scores-card')).not.toBeInTheDocument();
  });

  describe('a member whose own match is owed a score', () => {
    it("leaves out the member's own owed match and keeps the other teams' rows", () => {
      mocks.hook.matches = [{ id: 'm-own' }, { id: 'm-other' }];
      mocks.card = memberCard({ overdueMatches: [row('m-own')] });

      render(<PendingScoresSection />);

      expect(screen.getByTestId('pending-scores-card')).toHaveTextContent(/^m-own$/);
    });

    it('draws nothing when the only pending match is the one Score owed covers', () => {
      mocks.hook.matches = [{ id: 'm-own' }];
      mocks.card = memberCard({ overdueMatches: [row('m-own')] });

      const { container } = render(<PendingScoresSection />);

      expect(container).toBeEmptyDOMElement();
    });

    // A row has live scoring only. The league can list its match as pending a
    // moment before this page's clock moves the match to a Score owed line.
    it('keeps the match of an open row, which has no report form of its own', () => {
      mocks.hook.matches = [{ id: 'm-own-row' }];
      mocks.card = memberCard({ matches: [row('m-own-row'), row('m-late')] });

      render(<PendingScoresSection />);

      expect(screen.getByTestId('pending-scores-card')).toHaveTextContent(/^$/);
    });

    it.each([
      ['while Your matches is still loading', { isLoading: true }],
      ['when Your matches failed to load', { isError: true }],
    ])('hides nothing %s', (_case, state) => {
      mocks.hook.matches = [{ id: 'm-own' }];
      mocks.card = memberCard({ overdueMatches: [row('m-own')], ...state });

      render(<PendingScoresSection />);

      expect(screen.getByTestId('pending-scores-card')).toHaveTextContent(/^$/);
    });
  });

  it('hides nothing for a visitor', () => {
    mocks.hook.matches = [{ id: 'm-own' }, { id: 'm-other' }];

    render(<PendingScoresSection />);

    expect(screen.getByTestId('pending-scores-card')).toHaveTextContent(/^$/);
  });
});

describe('ownScoreActionIds', () => {
  it("never lists another team's match", () => {
    const card = memberCard({ overdueMatches: [row('m-other', { team1Id: 'a', team2Id: 'b' })] });

    expect([...ownScoreActionIds(card)]).toEqual([]);
  });
});
