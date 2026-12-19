import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Team } from '@/types';

import TeamHeader from '../TeamHeader';

// The trophy case and last match read data of their own; this file is about the name.
vi.mock('@/components/badges/TeamBadgeCollection', () => ({ default: () => null }));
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

  it('keeps the spelling of the name', () => {
    render(<TeamHeader team={team('Burning Holes & Taking Souls')} />);

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Burning Holes & Taking Souls'
    );
  });
});
