import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { MatchRow } from '@/components/home/MyMatchRow';
import type { Match } from '@/types';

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
    // 7pm on Thu 3 Sep 2026, local.
    date: new Date(2026, 8, 3, 19, 0, 0).toISOString(),
    location: 'Court 1',
    iscompleted: false,
    ...overrides,
  } as Match,
  opponent,
  weekNumber: 4,
});

const renderRow = (matchInfo = makeMatchInfo()) =>
  render(
    <MemoryRouter>
      <MatchRow matchInfo={matchInfo} myTeam={myTeam} />
    </MemoryRouter>
  );

const scheduleLink = () =>
  screen
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'))
    .find((href) => href?.startsWith('/schedule'));

describe('MyMatchRow link', () => {
  // UX audit SC-04: the row pointed at a bare /schedule, which opens on
  // whichever night the page guesses — never the one a previous match is on.
  it('points at the night the match is on, and the match itself', () => {
    renderRow();

    expect(scheduleLink()).toBe('/schedule?date=2026-09-03#match-match-9');
  });

  it('points at a previous match the same way', () => {
    renderRow(makeMatchInfo({ iscompleted: true }));

    expect(scheduleLink()).toBe('/schedule?date=2026-09-03#match-match-9');
  });

  // "Date TBD" matches exist; the row must still go somewhere sensible.
  it('falls back to the whole schedule when the match has no date', () => {
    renderRow(makeMatchInfo({ date: null as unknown as string }));

    expect(scheduleLink()).toBe('/schedule');
  });
});

describe('MyMatchRow Score live button', () => {
  // jsdom does no layout, so this pins the class. The button was 40px tall, under the 44px tap size.
  it('is 44px tall to tap', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    renderRow();

    expect(screen.getByRole('link', { name: /score .* live/i })).toHaveClass('min-h-[44px]');
  });
});

describe('MyMatchRow on a night with a final match', () => {
  // Tonight's card can hold the 6:30 game, already final, next to the 8:30 game.
  // Each row decides for itself whether it is played.
  it('shows the final row with its score and result, and no Score live', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    renderRow(makeMatchInfo({ iscompleted: true, team1_game_wins: 1, team2_game_wins: 2 }));

    expect(screen.getByText('Loss')).toBeInTheDocument();
    expect(screen.queryByText('vs')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /score .* live/i })).not.toBeInTheDocument();
  });

  it('shows the open row with vs and Score live', () => {
    mockUseCanScoreMatch.mockReturnValue({ canScore: true });
    renderRow(makeMatchInfo({ iscompleted: null }));

    expect(screen.getByText('vs')).toBeInTheDocument();
    expect(screen.queryByText('Win')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /score .* live/i })).toHaveAttribute(
      'href',
      '/matches/match-9/live'
    );
  });
});

describe('MyMatchRow team names', () => {
  // jsdom does no layout, so this pins the class. Names were cut at 80px even when
  // the row had room; they now take up to 112px and still end in "...".
  it('lets each team name use up to 112px and cuts it with an ellipsis after that', () => {
    renderRow(makeMatchInfo({ iscompleted: true, team1_game_wins: 2, team2_game_wins: 1 }));

    for (const name of ['Three Amigos', 'Baggin Rights']) {
      const label = screen.getByText(name);
      expect(label).toHaveClass('truncate', 'w-full', 'max-w-28');
      expect(label).not.toHaveClass('max-w-[80px]');
    }
    expect(screen.getByText('Win')).toBeInTheDocument();

    // The three-column row may shrink below the two names, so on a 320px phone
    // they truncate instead of pushing the arrow out of the card.
    const teamsRow = screen.getByText('Three Amigos').parentElement?.parentElement;
    expect(teamsRow).toContainElement(screen.getByText('Baggin Rights'));
    expect(teamsRow).toHaveClass('flex-1', 'min-w-0');
  });
});

describe('MyMatchRow hover glow', () => {
  // A blurred glow behind my team's logo lit up on hover. Paper has none.
  it('has no glow behind my logo on paper', () => {
    const { container } = renderRow();

    expect(container.querySelector('.blur-xl')).not.toBeInTheDocument();
  });
});
