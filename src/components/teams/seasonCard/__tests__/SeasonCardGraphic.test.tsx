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
  matchHref: null,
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
  notice: null,
  parts: { regular: '7–0', playoffs: null },
  total: '7–0',
  matches,
  options: [],
  lead: 'record',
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

  it('says why it names no finish', () => {
    show(0, {}, { ...card, notice: 'The records do not agree yet.' });
    expect(screen.getByText('The records do not agree yet.')).toBeInTheDocument();
  });

  it('makes a long team name smaller, so it takes no room from the results', () => {
    show(1);
    expect(screen.getByText(card.teamName)).toHaveStyle({ fontSize: '60px' });
  });

  it.each([
    [5, 5, null],
    [7, 4, 'and 3 more'],
  ])('draws %i results as %i rows, and says how many it left out', (count, rows, more) => {
    show(count);
    expect(screen.getAllByText('2–1')).toHaveLength(rows);
    expect(screen.queryByText(/more$/)?.textContent ?? null).toBe(more);
  });

  it('keeps the last match of a long run, with its score in orange', () => {
    show(7, { treatment: 'title', deciderId: 'm6' });
    const names = screen.getAllByText(/^Team \d$/).map((name) => name.textContent);
    expect(names).toEqual(['Team 0', 'Team 1', 'Team 2', 'Team 6']);
    const scores = screen.getAllByText('2–1');
    expect(scores.map((score) => score.style.backgroundColor !== '')).toEqual([
      false,
      false,
      false,
      true,
    ]);
  });

  it('keeps the seed with the opponent, and the win with this team', () => {
    const finals = matches.map((match) => ({ ...match, roundName: 'Grand Final' }));
    show(
      1,
      { treatment: 'title', seeds: { t0: 4 }, prizes: { m0: 'for the title' } },
      { ...card, matches: finals }
    );
    expect(screen.getByText('Grand Final')).toBeInTheDocument();
    expect(screen.getByText('Team 0')).toHaveTextContent('No. 4 seed Team 0');
    const ours = screen.getByText('for the title').parentElement;
    expect(ours).toHaveTextContent('Won2–1for the title');
    expect(ours).not.toHaveTextContent('Team 0');
  });
});
