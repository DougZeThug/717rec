import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import PastWinnersDisplay from '../PastWinnersDisplay';

const weeks = [
  {
    week: 3,
    winners: [
      { place: 1, names: 'Alex & Sam' },
      { place: 2, names: 'Jo & Pat' },
      { place: 4, names: 'Lee & Kim' },
    ],
  },
  { week: 2, winners: [] },
];

const renderDisplay = () =>
  render(
    <MemoryRouter>
      <PastWinnersDisplay pastWinners={weeks} />
    </MemoryRouter>
  );

describe('PastWinnersDisplay', () => {
  it('shows nothing when there are no past weeks', () => {
    const { container } = render(
      <MemoryRouter>
        <PastWinnersDisplay pastWinners={[]} />
      </MemoryRouter>
    );

    expect(container).toBeEmptyDOMElement();
  });

  it('lists each week with its winners and a medal or number for the place', () => {
    renderDisplay();

    expect(screen.getByText('Past Winners')).toBeInTheDocument();
    expect(screen.getByText('Week 3')).toBeInTheDocument();
    expect(screen.getByText('Alex & Sam')).toBeInTheDocument();
    // Paper prints placement seals, not medal emoji.
    expect(screen.getByText('1st place')).toHaveClass('sr-only');
    expect(screen.getByText('2nd place')).toHaveClass('sr-only');
    expect(screen.queryByText('🥇')).not.toBeInTheDocument();
    // Fourth place has no seal, so it shows its number.
    expect(screen.getByText('#4')).toBeInTheDocument();
  });

  it('prints a seal for third place too', () => {
    const { container } = render(
      <MemoryRouter>
        <PastWinnersDisplay
          pastWinners={[{ week: 1, winners: [{ place: 3, names: 'Bo & Cy' }] }]}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('3rd place')).toBeInTheDocument();
    expect(container.querySelector('[data-paper-badge="seal"]')).not.toBeNull();
  });

  it('says TBD for a week with no winners yet', () => {
    renderDisplay();

    expect(screen.getByText('Week 2')).toBeInTheDocument();
    expect(screen.getByText('TBD')).toBeInTheDocument();
  });

  // The week label was 11px, under the 12px floor for text a reader needs.
  it('draws the week label at 12px', () => {
    renderDisplay();

    const week = screen.getByText('Week 3');
    expect(week).toHaveClass('text-xs');
    expect(week).not.toHaveClass('text-2xs');
  });
});
