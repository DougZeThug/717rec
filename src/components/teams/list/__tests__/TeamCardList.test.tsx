import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';

const { mockAdminAccess, mockTheme } = vi.hoisted(() => ({
  mockAdminAccess: vi.fn(),
  mockTheme: vi.fn(),
}));

vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => mockAdminAccess() }));
vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => mockTheme(),
  useSeasonalThemeBase: () => mockTheme(),
}));
vi.mock('../../shared/TeamImage', () => ({
  TeamImage: ({ teamName }: { teamName: string }) => <span>{`logo of ${teamName}`}</span>,
}));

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
    mockTheme.mockReturnValue({ isWinterTheme: false });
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

  // The value under a StatBlock label: the label's row, then the value box.
  const statValue = (label: string) =>
    screen.getByText(label).parentElement?.nextElementSibling?.textContent;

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

  it('gives a visitor only View Details in the menu', async () => {
    renderCard({ onEdit: vi.fn(), onDelete: vi.fn() });

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    expect(await screen.findByRole('menuitem', { name: 'View Details' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('lets an admin edit the team from the menu', async () => {
    mockAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    const onEdit = vi.fn();
    renderCard({ onEdit, onDelete: vi.fn() });

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit' }));

    expect(onEdit).toHaveBeenCalledWith(team);
  });

  it('lets an admin delete the team from the menu', async () => {
    mockAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    const onDelete = vi.fn();
    renderCard({ onEdit: vi.fn(), onDelete });

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

    expect(onDelete).toHaveBeenCalledWith('team-1');
  });

  // A focused row is an ink bar on paper, so Delete turns cream there, as it
  // did through paper.css. Winter keeps the red on focus.
  it.each([
    [false, 'focus:text-paper-cream', 'focus:text-destructive-text'],
    [true, 'focus:text-destructive-text', 'focus:text-paper-cream'],
  ])('colours the focused Delete row (winter: %s)', async (winter, present, absent) => {
    mockAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    mockTheme.mockReturnValue({ isWinterTheme: winter });
    renderCard({ onEdit: vi.fn(), onDelete: vi.fn() });

    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));

    const deleteRow = await screen.findByRole('menuitem', { name: 'Delete' });
    expect(deleteRow).toHaveClass('text-destructive-text', present);
    expect(deleteRow).not.toHaveClass(absent);
  });

  it('renders the winter card for the winter theme', () => {
    mockTheme.mockReturnValue({ isWinterTheme: true });
    const { container } = renderCard();

    expect(container.querySelector('.winter-card-surface')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Corn Stars' })).toBeInTheDocument();
  });
});
