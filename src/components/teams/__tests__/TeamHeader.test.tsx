import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';

import { DeniedSeasonsContext } from '../seasonCard/deniedSeason';
import TeamHeader from '../TeamHeader';

// The trophy case and last match read data of their own; this file is about the
// name and the layout. The trophy case stand-in keeps its classes.
vi.mock('@/components/badges/TeamBadgeCollection', () => ({
  default: ({ className }: { className?: string }) => (
    <div data-testid="seals" className={className} />
  ),
}));
const mockBadges = vi.hoisted(() => ({ types: [] as string[], seasons: [] as string[] }));
vi.mock('@/hooks/useTeamBadges', () => ({
  useTeamBadges: () => ({
    data: mockBadges.types.map((badge_type, index) => ({
      badge_type,
      season_id: mockBadges.seasons[index] ?? null,
    })),
  }),
}));
vi.mock('@/components/teams/LastMatchHighlight', () => ({ default: () => null }));

const team = (name: string) => ({ id: 't1', name, divisionName: 'Competitive' }) as Team;

describe('TeamHeader', () => {
  // jsdom does no layout, so this pins the class. A 40-character name with no
  // space ran about 150px off a 320px phone and widened the seal row with it.
  it('lets a long unbroken name wrap instead of running off the screen', () => {
    render(<TeamHeader team={team('Supercalifragilisticexpialidocious123456')} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Supercalifragilisticexpialidocious123456' })
    ).toHaveClass('[overflow-wrap:anywhere]');
  });

  it.each([
    [['competitive_champion', 'recreational_champion', 'competitive_runner_up'], '2 titles'],
    [['competitive_champion', 'competitive_runner_up'], null],
    [[], null],
  ])('counts the titles, not every seal: %j', (types, text) => {
    mockBadges.types = types;
    render(<TeamHeader team={team('Cuzzo’s Clinic')} />);

    expect(screen.queryByText(/titles?$/)?.textContent ?? null).toBe(text);
  });

  it('counts a title that the bracket denies as open', () => {
    mockBadges.types = ['competitive_champion', 'competitive_champion', 'competitive_champion'];
    mockBadges.seasons = ['fall', 'summer', 'spring'];
    render(
      <DeniedSeasonsContext.Provider value={new Set(['fall'])}>
        <TeamHeader team={team('Cuzzo’s Clinic')} />
      </DeniedSeasonsContext.Provider>
    );
    mockBadges.seasons = [];

    expect(screen.getByText('2 or 3 titles')).toBeInTheDocument();
  });

  it('prints no count when the only title is the open one', () => {
    mockBadges.types = ['competitive_champion'];
    mockBadges.seasons = ['fall'];
    render(
      <DeniedSeasonsContext.Provider value={new Set(['fall'])}>
        <TeamHeader team={team('Cuzzo’s Clinic')} />
      </DeniedSeasonsContext.Provider>
    );
    mockBadges.seasons = [];

    expect(screen.queryByText(/titles?$|review/i)).not.toBeInTheDocument();
  });

  it.each([
    ['Competitive', true],
    ['Hidden', false],
    ['Hidden2', false],
  ])('prints the division %s as a tag: %s', (divisionName, isShown) => {
    render(<TeamHeader team={{ ...team('Jager Bombers'), divisionName }} />);

    expect(screen.queryAllByText(divisionName)).toHaveLength(isShown ? 1 : 0);
  });

  it('keeps the spelling of the name', () => {
    render(<TeamHeader team={team('Burning Holes & Taking Souls')} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Burning Holes & Taking Souls'
    );
  });

  // jsdom does no layout, so this pins the classes. Phones and tablets keep the
  // centred stack; only a wide page (64rem, TeamDetails' @container) puts the
  // logo beside the name and reads from the left.
  it('keeps the centred phone stack and goes side by side only on a wide page', () => {
    const { container } = render(<TeamHeader team={team('Falcons')} />);

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass('flex', 'flex-col', 'items-center', 'mb-0', 'md:mb-4');
    expect(root).toHaveClass('@5xl:flex-row', '@5xl:gap-6', '@5xl:mb-0');

    const logoBox = root.firstElementChild as HTMLElement;
    expect(logoBox).toHaveClass('mb-0.5', 'md:mb-4', '@5xl:mb-0');
    expect(logoBox.firstElementChild).toHaveClass('size-28', 'md:size-52', '@5xl:size-40');

    const nameBlock = screen.getByRole('heading', { level: 1 }).parentElement as HTMLElement;
    expect(nameBlock).toHaveClass('text-center', '@5xl:text-left');
    expect(screen.getByText('Competitive').parentElement).toHaveClass(
      'justify-center',
      '@5xl:justify-start'
    );
    const seals = screen.getByTestId('seals');
    expect(seals).toHaveClass('justify-center', 'gap-1.5', 'md:gap-3', '@5xl:justify-start');
    expect(seals.parentElement).toHaveClass('justify-center', '@5xl:justify-start');
  });
});
