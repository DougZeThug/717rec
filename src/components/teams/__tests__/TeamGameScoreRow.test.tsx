import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { Match } from '@/types';

import TeamGameScoreRow from '../TeamGameScoreRow';

const match = (overrides: Partial<Match> = {}) =>
  ({
    id: 'match-1',
    team1Id: 'team-a',
    team2Id: 'team-b',
    team1Details: { name: 'Rail Riders', image_url: 'https://example.com/rr.png' },
    team2Details: { name: 'Bag Bandits', logo_url: null },
    iscompleted: true,
    winnerId: 'team-a',
    team1_game_wins: 2,
    team2_game_wins: 1,
    date: '2026-06-10T18:00:00',
    ...overrides,
  }) as unknown as Match;

const renderRow = (props: Partial<React.ComponentProps<typeof TeamGameScoreRow>> = {}) =>
  render(
    <MemoryRouter>
      <TeamGameScoreRow match={match()} teamId="team-a" {...props} />
    </MemoryRouter>
  );

describe('TeamGameScoreRow', () => {
  it('shows the date, both team names and the game score', () => {
    renderRow();

    expect(screen.getByText('WED 06.10.26')).toBeInTheDocument();
    expect(screen.getByText('Rail Riders')).toBeInTheDocument();
    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    expect(screen.getByText('–').parentElement).toHaveTextContent('2 – 1');
  });

  it('links each team name and logo to its team page', () => {
    const { container } = renderRow();

    const links = [...container.querySelectorAll('a')];
    const railRidersLinks = links.filter(
      (link) => link.getAttribute('href') === '/teams/rail-riders'
    );
    const banditsLinks = links.filter((link) => link.getAttribute('href') === '/teams/bag-bandits');

    expect(railRidersLinks).toHaveLength(2);
    expect(banditsLinks).toHaveLength(2);
  });

  it('keeps the logo links out of the tab order and the screen reader list', () => {
    const { container } = renderRow();

    const links = [...container.querySelectorAll('a')];
    const logoLinks = links.filter((link) => link.querySelector('span[title]') === null);
    const nameLinks = links.filter((link) => link.querySelector('span[title]') !== null);

    expect(logoLinks).toHaveLength(2);
    for (const link of logoLinks) {
      expect(link).toHaveAttribute('aria-hidden', 'true');
      expect(link).toHaveAttribute('tabindex', '-1');
    }
    // The name links stay: one tab stop per team.
    expect(nameLinks).toHaveLength(2);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/teams/rail-riders',
      '/teams/bag-bandits',
    ]);
  });

  it('lets a long name wrap onto two lines instead of cutting it with an ellipsis', () => {
    renderRow({
      match: match({
        team1Details: {
          team_id: 'team-a',
          name: 'Rail Riders With A Very Long Name',
          image_url: null,
          logo_url: null,
          divisionName: null,
          division_id: null,
          power_score: null,
          sos: null,
        },
      }),
    });

    const name = screen.getByText('Rail Riders With A Very Long Name');
    expect(name.className).toContain('line-clamp-2');
    expect(name.className).toContain('break-words');
    expect(name.className).not.toContain('truncate');
  });

  it("falls back to the team's initials when a team has no logo", () => {
    renderRow();

    // Bag Bandits: the same initials as every other team picture, not one letter.
    expect(screen.getByText('BB')).toBeInTheDocument();
  });

  it('colours the winner green and the loser red when highlighting is on', () => {
    renderRow({ highlightWinnerLoser: true });

    expect(screen.getByText('Rail Riders')).toHaveClass('text-success');
    expect(screen.getByText('Bag Bandits')).toHaveClass('text-destructive-text');
  });

  it('colours the away winner green when the away team wins', () => {
    renderRow({
      highlightWinnerLoser: true,
      match: match({ winnerId: 'team-b', team1_game_wins: 0, team2_game_wins: 2 }),
    });

    expect(screen.getByText('Bag Bandits')).toHaveClass('text-success');
    expect(screen.getByText('Rail Riders')).toHaveClass('text-destructive-text');
  });

  // The winner comes from the recorded winner, never the game counts. With no
  // usable counts the row prints "Final", not a made-up 0–0.
  it.each([
    ['no game counts', { team1_game_wins: undefined, team2_game_wins: undefined }],
    ['0–0 game counts', { team1_game_wins: 0, team2_game_wins: 0 }],
    ['counts that contradict the winner', { team1_game_wins: 1, team2_game_wins: 2 }],
  ])('colours the recorded winner and prints Final with %s', (_case, counts) => {
    renderRow({ highlightWinnerLoser: true, match: match(counts) });

    expect(screen.getByText('Final')).toBeInTheDocument();
    expect(screen.queryByText('–')).not.toBeInTheDocument();
    expect(screen.getByText('Rail Riders')).toHaveClass('text-success');
    expect(screen.getByText('Bag Bandits')).toHaveClass('text-destructive-text');
  });

  it('colours nobody on a tie and prints the level game counts', () => {
    renderRow({
      highlightWinnerLoser: true,
      match: match({ winnerId: undefined, team1_game_wins: 1, team2_game_wins: 1 }),
    });

    expect(screen.getByText('–').parentElement).toHaveTextContent('1 – 1');
    for (const name of ['Rail Riders', 'Bag Bandits']) {
      expect(screen.getByText(name)).not.toHaveClass('text-success', 'text-destructive-text');
    }
  });

  // Team names print in poster type on the paper page (paper.css .paper-num);
  // Bebas stays where the paper page is off.
  it('marks both team names for the paper poster type', () => {
    renderRow();

    for (const name of ['Rail Riders', 'Bag Bandits']) {
      expect(screen.getByText(name)).toHaveClass('paper-num', 'font-bebas');
    }
  });

  it('adds no winner or loser colour when highlighting is off', () => {
    renderRow();

    expect(screen.getByText('Rail Riders')).not.toHaveClass(
      'text-success',
      'text-destructive-text'
    );
    expect(screen.getByText('Bag Bandits')).not.toHaveClass(
      'text-success',
      'text-destructive-text'
    );
  });
});
