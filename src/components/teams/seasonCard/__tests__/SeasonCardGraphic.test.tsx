import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { NamedMatch, SeasonCard, SeasonCardOption } from '@/utils/seasonCard/buildSeasonCard';
import { presentCard } from '@/utils/seasonCard/presentCard';

import SeasonCardGraphic from '../SeasonCardGraphic';

const matches = Array.from({ length: 7 }, (_, index): NamedMatch => ({
  id: `m${index}`,
  seasonId: 'fall',
  opponentId: `t${index}`,
  opponentName: `Team ${index}`,
  opponentLogoUrl: null,
  roundName: null,
  result: 'W',
  games: [2, 1],
  date: null,
  playoff: null,
}));
const card: SeasonCard = {
  teamName: 'Burning Holes & Taking Souls Lancaster',
  nameToday: null,
  seasonId: 'fall',
  seasonName: 'Fall 2026',
  divisionName: null,
  finish: null,
  parts: { regular: '7–0', playoffs: null },
  total: '7–0',
  matches,
  options: [],
};
const show = (count: number, option: Partial<SeasonCardOption> = {}, shownCard = card) =>
  render(
    <SeasonCardGraphic
      shown={presentCard(shownCard, {
        key: 'game-3',
        label: '',
        headline: 'Headline.',
        text: 'Text.',
        treatment: 'ledger',
        matchIds: matches.slice(0, count).map(({ id }) => id),
        link: null,
        ...option,
      })}
      logoSrc={null}
      asOf="December 28, 2026"
    />
  );

describe('SeasonCardGraphic', () => {
  it('draws the initials without art, the record, and the day of its results', () => {
    show(0, { treatment: 'strip' });
    expect(screen.getByText('BH')).toBeInTheDocument();
    expect(screen.getAllByText('7–0')).toHaveLength(2);
    expect(screen.getAllByText('W')).toHaveLength(7);
    expect(screen.getByText('Results as of December 28, 2026')).toBeInTheDocument();
  });

  it('makes a long team name smaller, so it takes no room from the results', () => {
    show(1);
    expect(screen.getByText(card.teamName)).toHaveStyle({ fontSize: '60px' });
  });

  it.each([
    [5, 5, null],
    [7, 4, '3 earlier matches'],
  ])('draws %i results as %i rows, and says how many it left out', (count, rows, more) => {
    show(count);
    expect(screen.getAllByText('2–1')).toHaveLength(rows);
    expect(screen.queryByText(/earlier matches$/)?.textContent ?? null).toBe(more);
  });

  it('keeps the decisive final when the route is longer than the exported ledger', () => {
    const finals = matches.map((match, i) => ({
      ...match,
      roundName: i === 6 ? 'Grand Final' : 'Winners',
    }));
    show(7, { treatment: 'title', roles: { m6: 'Won the title' } }, { ...card, matches: finals });
    expect(screen.getByText('Grand Final · Won the title')).toBeInTheDocument();
    expect(screen.getByText('Team 6')).toBeInTheDocument();
    expect(screen.queryByText('Team 0')).not.toBeInTheDocument();
  });

  it('prints the round and what the match did beside the opponent', () => {
    const finals = matches.map((match) => ({ ...match, roundName: 'Grand Final' }));
    show(1, { treatment: 'title', roles: { m0: 'Won the title' } }, { ...card, matches: finals });
    expect(screen.getByText('Grand Final · Won the title')).toBeInTheDocument();
    expect(screen.getByText('Team 0')).toBeInTheDocument();
  });
});
