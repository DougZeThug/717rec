import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';

const { mockAdminAccess } = vi.hoisted(() => ({
  mockAdminAccess: vi.fn(),
}));

vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => mockAdminAccess() }));
vi.mock('@/components/shared/TeamLogo', () => ({
  TeamLogo: ({ teamName, size }: { teamName: string; size: string }) => (
    <span data-size={size}>{`logo of ${teamName}`}</span>
  ),
}));

import { LastSeasonContext, type LastSeasonLookup } from '../../shared/useLastSeasonRecord';
import { TeamCardList } from '../TeamCardList';

const team: Team = {
  id: 'team-1',
  name: 'Corn Stars',
  wins: 4,
  losses: 2,
  game_wins: 9,
  game_losses: 5,
  power_score: 1.25,
  sos: 0.55,
  divisionName: 'Competitive',
  players: ['Ann', 'Bob'],
};

const renderCard = (props: Partial<React.ComponentProps<typeof TeamCardList>> = {}) =>
  render(
    <MemoryRouter>
      <TeamCardList team={team} {...props} />
    </MemoryRouter>
  );

describe('TeamCardList', () => {
  beforeAll(() => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    mockAdminAccess.mockReturnValue({ isAdminAccessGranted: false });
  });

  it('shows the team name as a link with its record, games and players', () => {
    renderCard();

    expect(screen.getByRole('heading', { name: 'Corn Stars' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Corn Stars/ })[0]).toHaveAttribute(
      'href',
      '/teams/corn-stars'
    );
    expect(screen.getByText('9 - 5')).toBeInTheDocument();
    expect(screen.getByText('0.550')).toBeInTheDocument();
    expect(screen.getByText('Ann')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
  });

  it('gives the name link a 44px tap area', () => {
    renderCard();

    expect(screen.getByRole('heading', { name: 'Corn Stars' }).closest('a')).toHaveClass(
      'hit-area-44'
    );
  });

  // The value beside a figure's label (dt, then its dd).
  const statValue = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

  it('shows a dash, not N/A, for the SOS and Power Score of a team with no games', () => {
    renderCard({
      team: {
        ...team,
        wins: 0,
        losses: 0,
        game_wins: 0,
        game_losses: 0,
        power_score: null,
        sos: null,
      },
    });

    expect(statValue('SOS')).toBe('—');
    expect(statValue('Power Score')).toBe('—');
    expect(screen.queryByText('N/A')).not.toBeInTheDocument();
  });

  it('shows a dash for SOS when a team has played but has no SOS stored', () => {
    renderCard({ team: { ...team, sos: null } });

    expect(statValue('SOS')).toBe('—');
  });

  describe('with no result this season (the Teams page passes last season)', () => {
    const offSeason: Team = {
      ...team,
      wins: 0,
      losses: 0,
      game_wins: 0,
      game_losses: 0,
      power_score: null,
      sos: null,
    };
    const renderWith = (lookup: LastSeasonLookup, card: Team = offSeason) =>
      render(
        <MemoryRouter>
          <LastSeasonContext.Provider value={lookup}>
            <TeamCardList team={card} />
          </LastSeasonContext.Provider>
        </MemoryRouter>
      );
    const fall = {
      seasonId: 's-fall',
      seasonName: 'Fall 2026',
      divisionName: 'Competitive',
      matchWins: 12,
      matchLosses: 4,
      gameWins: 26,
      gameLosses: 11,
      powerScore: 71.25,
      playoffRank: null,
      isChampion: false,
      isRunnerUp: false,
    };

    // This season's Games, Power Score and SOS could only be a row of dashes.
    it('shows last season by name with its record and Power, and no empty stats for this season', () => {
      renderWith({ byTeam: new Map([['team-1', fall]]), failed: false });

      expect(statValue('Fall 2026')).toBe('12–4');
      for (const label of ['Games', 'Power Score', 'SOS']) {
        expect(screen.queryByText(label)).not.toBeInTheDocument();
      }
      expect(screen.queryByText('—')).not.toBeInTheDocument();
      expect(screen.queryByText(/0 - 0/)).not.toBeInTheDocument();
      expect(statValue('Power')).toBe('71.3');
    });

    it('leaves Power out when last season has no score', () => {
      const noScore = { ...fall, powerScore: null };
      renderWith({ byTeam: new Map([['team-1', noScore]]), failed: false });

      expect(statValue('Fall 2026')).toBe('12–4');
      expect(screen.queryByText('Power')).not.toBeInTheDocument();
    });

    it('says the record is unavailable when the read failed', () => {
      renderWith({ byTeam: undefined, failed: true });

      expect(statValue('Record')).toBe('Unavailable');
    });

    it('leaves a team with a result this season unchanged', () => {
      renderWith({ byTeam: new Map([['team-1', fall]]), failed: false }, team);

      expect(statValue('Games')).toBe('9 - 5');
      expect(statValue('Power Score')).toBe('1.3');
      expect(statValue('SOS')).toBe('0.550');
      expect(screen.queryByText('Fall 2026')).not.toBeInTheDocument();
    });
  });

  // The menu held one item for a visitor: View Details, the link of the name.
  it('gives a visitor no menu, and the name still opens the team', () => {
    renderCard({ onEdit: vi.fn(), onDelete: vi.fn() });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Corn Stars' })).toHaveAttribute(
      'href',
      '/teams/corn-stars'
    );
  });

  it('lets an admin edit the team from the menu', async () => {
    mockAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    const onEdit = vi.fn();
    renderCard({ onEdit, onDelete: vi.fn() });

    await userEvent.click(screen.getByRole('button', { name: 'More for Corn Stars' }));
    expect(await screen.findByRole('menuitem', { name: 'View Details' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));

    expect(onEdit).toHaveBeenCalledWith(team);
  });

  it('lets an admin delete the team from the menu', async () => {
    mockAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    const onDelete = vi.fn();
    renderCard({ onEdit: vi.fn(), onDelete });

    await userEvent.click(screen.getByRole('button', { name: 'More for Corn Stars' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledWith('team-1');
  });

  // A focused row is an ink bar on paper, so Delete turns cream there, as it
  // did through paper.css.
  it('colours the focused Delete row cream', async () => {
    mockAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    renderCard({ onEdit: vi.fn(), onDelete: vi.fn() });

    await userEvent.click(screen.getByRole('button', { name: 'More for Corn Stars' }));

    const deleteRow = await screen.findByRole('menuitem', { name: 'Delete' });
    expect(deleteRow).toHaveClass('text-destructive-text', 'focus:text-paper-cream');
    expect(deleteRow).not.toHaveClass('focus:text-destructive-text');
  });

  it('lays the row out compactly: a square logo beside the name, figures in one list', () => {
    renderCard();

    // The logo link repeats the name link, so it is not a second tab stop.
    const links = screen.getAllByRole('link', { name: /Corn Stars/ });
    expect(links).toHaveLength(1);
    expect(links[0]).toContainElement(screen.getByRole('heading', { name: 'Corn Stars' }));

    // The shared logo fills its square, so a missing logo shows initials.
    expect(screen.getByText('logo of Corn Stars')).toHaveAttribute('data-size', 'fill');

    const figures = screen.getAllByRole('term').map((term) => term.textContent);
    expect(figures).toEqual(['Record', 'Games', 'Power Score', 'SOS']);
    expect(statValue('Record')).toBe('4-2');
  });

  it('draws the card on the card surface', () => {
    const { container } = renderCard();

    expect(container.querySelector('.team-list-card')).toHaveClass('bg-card', 'border-border');
    expect(screen.getByRole('heading', { name: 'Corn Stars' })).toBeInTheDocument();
  });
});
