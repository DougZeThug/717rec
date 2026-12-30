import { render, screen, within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import PastWinnersDisplay from '../PastWinnersDisplay';

type Weeks = React.ComponentProps<typeof PastWinnersDisplay>['pastWinners'];

const week = (number: number, ...names: string[]): Weeks[number] => ({
  week: number,
  winners: names.map((name, i) => ({ place: i + 1, names: name })),
});

/** The week labels under "Other weeks" (or "Past winners"), top to bottom. */
const listedWeeks = () =>
  screen
    .queryAllByRole('listitem')
    .map((item) => item.firstElementChild?.textContent ?? '')
    .filter((label) => label.startsWith('Week'));

describe('PastWinnersDisplay', () => {
  it('shows nothing when there are no past weeks', () => {
    const { container } = render(<PastWinnersDisplay pastWinners={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('leads with the newest winning pair, then its other places, then the other weeks', () => {
    const saved = [
      week(1, 'Ann & Bo'),
      week(3, 'Alex & Sam', 'Jo & Pat', 'Lee & Kim'),
      week(2, 'Cy & Di'),
    ];
    const before = structuredClone(saved);
    render(<PastWinnersDisplay pastWinners={saved} />);

    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    ).toEqual(['Latest winners · Week 3', 'Other weeks']);
    expect(screen.getByText('Alex & Sam')).toHaveClass('paper-display');
    expect(screen.getByText('Jo & Pat')).not.toHaveClass('paper-display');
    expect(screen.getByText('Lee & Kim')).toBeInTheDocument();
    expect(listedWeeks()).toEqual(['Week 2', 'Week 1']);
    // The pair is named once, and the saved list keeps its own order.
    expect(screen.getAllByText('Alex & Sam')).toHaveLength(1);
    expect(saved).toEqual(before);
  });

  it('does not lead with a newer week whose names are blank', () => {
    render(<PastWinnersDisplay pastWinners={[week(2, ' Cy & Di '), week(3, '', '  '), week(4)]} />);

    expect(screen.getByText('Latest winners · Week 2')).toBeInTheDocument();
    expect(screen.getByText('Cy & Di')).toHaveClass('paper-display');
    expect(listedWeeks()).toEqual(['Week 4', 'Week 3']);
    // A blank name prints no empty place: the week says TBD.
    expect(screen.getAllByText('TBD')).toHaveLength(2);
    expect(screen.queryByText('2nd place')).not.toBeInTheDocument();
  });

  it('does not lead with a week that has no first place', () => {
    render(
      <PastWinnersDisplay
        pastWinners={[week(1, 'Ann & Bo'), { week: 2, winners: [{ place: 2, names: 'Jo & Pat' }] }]}
      />
    );

    expect(screen.getByText('Latest winners · Week 1')).toBeInTheDocument();
    expect(listedWeeks()).toEqual(['Week 2']);
  });

  it('keeps one plain list, newest first, while no week has a winner', () => {
    render(<PastWinnersDisplay pastWinners={[week(1), week(2, '')]} />);

    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Past winners');
    expect(listedWeeks()).toEqual(['Week 2', 'Week 1']);
  });

  it('leaves "Other weeks" out when there is only one week', () => {
    render(<PastWinnersDisplay pastWinners={[week(1, 'Ann & Bo')]} />);

    expect(screen.queryByText('Other weeks')).not.toBeInTheDocument();
  });

  it('takes the later entry as newer when two weeks share a number', () => {
    render(<PastWinnersDisplay pastWinners={[week(2, 'First & Entry'), week(2, 'Later & Fix')]} />);

    expect(screen.getByText('Later & Fix')).toHaveClass('paper-display');
    expect(listedWeeks()).toEqual(['Week 2']);
  });

  it('counts a week with no readable number as the oldest, and never prints "undefined"', () => {
    const { container } = render(
      <PastWinnersDisplay
        pastWinners={[
          { winners: [{ place: 1, names: 'No & Number' }] } as unknown as Weeks[number],
          week(1, 'Ann & Bo'),
        ]}
      />
    );

    expect(screen.getByText('Latest winners · Week 1')).toBeInTheDocument();
    expect(screen.getByText('No & Number')).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/undefined|NaN/);
  });

  it('marks each place with a seal and words, or its number after third', () => {
    const { container } = render(
      <PastWinnersDisplay pastWinners={[week(1, 'A & B', 'C & D', 'E & F', 'G & H')]} />
    );

    for (const label of ['1st place', '2nd place', '3rd place']) {
      expect(screen.getByText(label)).toHaveClass('sr-only');
    }
    expect(container.querySelectorAll('[data-paper-badge="seal"]')).toHaveLength(3);
    expect(screen.getByText('#4')).toBeInTheDocument();
  });

  it('prints the pair larger when the results lead the card', () => {
    const { rerender } = render(<PastWinnersDisplay pastWinners={[week(1, 'A & B')]} />);
    expect(screen.getByText('A & B')).toHaveClass('text-[28px]');

    rerender(<PastWinnersDisplay pastWinners={[week(1, 'A & B')]} large />);
    expect(screen.getByText('A & B')).toHaveClass('text-[36px]', 'md:text-[40px]');
  });

  it('gives two pairs in first place the same type', () => {
    render(
      <PastWinnersDisplay
        pastWinners={[
          {
            week: 3,
            winners: [
              { place: 1, names: 'Max & Sam' },
              { place: 1, names: 'Jo & Pat' },
              { place: 3, names: 'Lee & Kim' },
            ],
          },
        ]}
      />
    );
    expect(screen.getByText('Max & Sam')).toHaveClass('paper-display');
    expect(screen.getByText('Jo & Pat')).toHaveClass('paper-display');
    expect(screen.getByText('Lee & Kim')).not.toHaveClass('paper-display');
    expect(screen.getAllByText('1st place')).toHaveLength(2);
  });

  it('is one plain list when the title of the card names the winners', () => {
    render(
      <PastWinnersDisplay pastWinners={[week(1, 'A & B'), week(2, 'C & D', 'E & F')]} isTold />
    );
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('Past winners');
    expect(listedWeeks()).toEqual(['Week 2', 'Week 1']);
    expect(screen.getByText('C & D')).not.toHaveClass('paper-display');
    expect(screen.getByText('E & F')).toBeInTheDocument();
  });

  // The week label was 11px, under the 12px floor for text a reader needs.
  it('draws the labels at 12px', () => {
    render(<PastWinnersDisplay pastWinners={[week(1, 'A & B'), week(2, 'C & D')]} />);

    const list = screen.getByText('Other weeks').parentElement as HTMLElement;
    expect(within(list).getByText('Week 1')).toHaveClass('text-xs');
    expect(screen.getByText('Latest winners · Week 2')).toHaveClass('text-xs');
  });
});
