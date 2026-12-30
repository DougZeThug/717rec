import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import type { SeasonCard, SeasonCardOption } from '@/utils/seasonCard/buildSeasonCard';

const useSeasonCard = vi.fn();
vi.mock('@/hooks/teams/useSeasonCard', () => ({
  useSeasonCard: (...args: unknown[]) => useSeasonCard(...args),
}));

import LastSeasonStory from '../LastSeasonStory';

const option = (key: string, headline: string, event?: string): SeasonCardOption => ({
  key,
  label: key,
  headline,
  text: '',
  treatment: 'strip',
  matchIds: [],
  event,
  link: null,
});
const card = (overrides: Partial<SeasonCard> = {}): SeasonCard => ({
  teamName: 'Corn Kitties',
  nameToday: null,
  seasonId: 'fall',
  seasonName: 'Fall 2026',
  divisionName: 'Recreational',
  finish: null,
  notice: null,
  parts: { regular: '10–7', playoffs: null },
  total: '10–7',
  matches: [],
  lead: 'title-seed',
  options: [
    option('title-seed', 'Seeded seventh. Finished first.', 'abc'),
    option('record', '10–7 in Fall 2026.'),
  ],
  ...overrides,
});

const show = (answer: { result: unknown; error?: unknown; isPaused?: boolean }) => {
  useSeasonCard.mockReturnValue({ error: null, ...answer });
  return render(
    <MemoryRouter>
      <LastSeasonStory
        teamId="us"
        seasonId="fall"
        cardPath="/teams/us"
        placeholder={<p>Reading</p>}
      />
    </MemoryRouter>
  );
};

describe('LastSeasonStory', () => {
  it('says the first story of the season card and opens the card at that story', () => {
    show({ result: { kind: 'card', card: card() } });

    expect(useSeasonCard).toHaveBeenCalledWith('us', 'last');
    expect(
      screen.getByRole('link', { name: 'Seeded seventh. Finished first. See the season card' })
    ).toHaveAttribute('href', '/teams/us?card=fall&moment=title-seed&event=abc');
  });

  it('does not say a plain record twice: only the way in is left', () => {
    show({ result: { kind: 'card', card: card({ lead: 'record' }) } });

    expect(screen.getByRole('link', { name: 'See the season card' })).toHaveAttribute(
      'href',
      '/teams/us?card=fall&moment=record'
    );
    expect(screen.queryByText(/10–7/)).not.toBeInTheDocument();
  });

  it('holds its place while the season is read', () => {
    show({ result: null });

    expect(screen.getByText('Reading')).toBeInTheDocument();
  });

  it.each([
    ['the read failed', { result: null, error: new Error('offline') }],
    ['there is no signal', { result: null, isPaused: true }],
    ['there is no card', { result: { kind: 'open' } }],
    [
      'the card is about another season than the figures',
      { result: { kind: 'card', card: card({ seasonId: 'summer' }) } },
    ],
  ])('draws nothing when %s', (_case, answer) => {
    const { container } = show(answer);

    expect(container).toBeEmptyDOMElement();
  });
});
