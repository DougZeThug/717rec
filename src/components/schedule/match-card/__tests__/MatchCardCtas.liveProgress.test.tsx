import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { Match } from '@/types';
import type { LiveProgress } from '@/utils/liveScoring/liveProgress';

vi.mock('@/components/live-scoring/MatchRecapDialog', () => ({ MatchRecapDialog: () => null }));

import { MatchCardCtas } from '../MatchCardCtas';

const match: Match = {
  id: 'match-1',
  team1Id: 't1',
  team2Id: 't2',
  date: '2026-12-18T02:00:00.000Z',
  iscompleted: false,
};

const renderCtas = (liveProgress?: LiveProgress, canScore = true, isLiveScoreShown = false) =>
  render(
    <MemoryRouter>
      <MatchCardCtas
        match={match}
        isCompleted={false}
        canScore={canScore}
        team1Name="A"
        team2Name="B"
        liveProgress={liveProgress}
        isLiveScoreShown={isLiveScoreShown}
      />
    </MemoryRouter>
  );

const decided: LiveProgress = { isDecided: true, gameWins: { t2: 2, t1: 1 } };

describe('MatchCardCtas for a scorer', () => {
  it.each([
    { state: 'not started', progress: undefined, text: 'Live score this match' },
    {
      state: 'in play',
      progress: { isDecided: false, gameWins: { t1: 1 } },
      text: 'Resume live scoring',
    },
    { state: 'decided', progress: decided, text: '1–2 · Awaiting confirmation' },
  ])('says "$text" when the match is $state', ({ progress, text }) => {
    renderCtas(progress);
    const link = screen.getByRole('link');
    expect(link).toHaveTextContent(text);
    expect(link).toHaveAccessibleName(new RegExp(`^${text}, .*A vs B$`));
    expect(link).toHaveAttribute('href', '/matches/match-1/live');
  });

  it('says "View games" when the score row already has the score', () => {
    renderCtas(decided, true, true);
    const link = screen.getByRole('link', { name: 'View games, A vs B' });
    expect(link).toHaveTextContent(/^View games$/);
    expect(link).toHaveAttribute('href', '/matches/match-1/live');
  });

  it('keeps the games from someone who may not score', () => {
    renderCtas(decided, false);
    expect(screen.queryByText(/Awaiting confirmation|1–2/)).not.toBeInTheDocument();
  });
});
