import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FALLBACK_TEAM_IMAGE } from '@/constants/images';
import type { Team } from '@/types';

// Confetti fires only when an admin finalizes the playoffs, never on view.
const confettiMock = vi.hoisted(() => vi.fn());

vi.mock('@/utils/confetti', () => ({
  fireChampionConfetti: (...args: unknown[]) => confettiMock(...args),
}));
vi.mock('canvas-confetti', () => ({ default: confettiMock }));

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));

import ChampionDisplay from '../ChampionDisplay';

const teams = [
  { id: 't-1', name: 'Bag Bandits', divisionName: 'Division A' },
  { id: 't-2', name: 'Corn Stars', divisionName: null },
] as unknown as Team[];

describe('ChampionDisplay', () => {
  it('shows the team logo and swaps in the fallback image when it fails to load', () => {
    const withLogo = [
      { id: 't-3', name: 'Sack Attack', logoUrl: 'https://example.com/logo.png' },
    ] as unknown as Team[];
    render(<ChampionDisplay championId="t-3" teams={withLogo} />);

    const logo = screen.getByAltText('Sack Attack');
    expect(logo).toHaveAttribute('src', 'https://example.com/logo.png');
    fireEvent.error(logo);

    expect(logo).toHaveAttribute('src', FALLBACK_TEAM_IMAGE);
    expect(screen.getByText('Division Winner')).toBeInTheDocument();
  });

  it('shows the champion with no confetti, on the first view and every later one', () => {
    const { unmount } = render(<ChampionDisplay championId="t-1" teams={teams} />);

    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    unmount();
    render(<ChampionDisplay championId="t-1" teams={teams} />);

    expect(screen.getByText('Bag Bandits')).toBeInTheDocument();
    expect(confettiMock).not.toHaveBeenCalled();
  });

  it('stamps the trophy in the paper look above the heading', () => {
    const { container } = render(<ChampionDisplay championId="t-1" teams={teams} />);

    expect(container.querySelector('.paper-stamp-box')).not.toBeNull();
    // On the paper page, paper.css sets this heading's colour (`color: inherit`).
    expect(screen.getByRole('heading', { name: 'Tournament Champion' })).toHaveClass(
      'paper-caps',
      'text-foreground'
    );
  });

  it('renders nothing without a champion id', () => {
    const { container } = render(<ChampionDisplay teams={teams} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when the champion is not in the team list', () => {
    const { container } = render(<ChampionDisplay championId="missing" teams={teams} />);

    expect(container).toBeEmptyDOMElement();
  });
});
