import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecordBookSource, RecordSeasonStat } from '@/utils/history/recordBook';
import type { SeasonPhase } from '@/utils/schedule/nightOutlook';

const mockUseSource = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/history/useRecordBookSource', () => ({
  useRecordBookSource: (enabled: boolean) => mockUseSource(enabled),
}));

import OffseasonEdition from '../OffseasonEdition';

const stat = (
  teamId: string,
  seasonId: string,
  divisionName: string,
  numbers: [score: number, wins: number, losses: number, gameWins: number],
  champion = false
): RecordSeasonStat => {
  const [powerScore, matchWins, matchLosses, gameWins] = numbers;
  return {
    teamId,
    seasonId,
    divisionName,
    champion,
    powerScore,
    matchWins,
    matchLosses,
    gameWins,
    gameLosses: 0,
  };
};

const season = (id: string, name: string, startDate: string) => ({
  id,
  name,
  startDate,
  endDate: null,
  isActive: false,
  playoffsActive: false,
});

/** Two finished seasons that give every one of the six stories something to say. */
const SOURCE: RecordBookSource = {
  seasons: [season('s1', 'Spring 2026', '2026-03-05'), season('s2', 'Fall 2026', '2026-09-03')],
  teams: [
    { id: 'hawks', name: 'Harbor Hawks' },
    { id: 'owls', name: 'Quarry Owls' },
  ],
  seasonStats: [
    stat('hawks', 's1', 'Competitive', [0.8, 10, 2, 20], true),
    stat('owls', 's1', 'Competitive', [0.4, 2, 10, 5]),
    stat('hawks', 's2', 'Competitive', [0.7, 9, 3, 18], true),
    stat('owls', 's2', 'Competitive', [0.5, 3, 9, 8]),
  ],
  regularMatches: Array.from({ length: 10 }, (_, index) => ({
    id: `m${index}`,
    seasonId: 's2',
    date: `2026-09-${10 + index}T23:00:00Z`,
    team1Id: 'hawks',
    team2Id: 'owls',
    winnerId: index < 5 ? 'hawks' : 'owls',
  })),
  playoffMatches: [],
  brackets: [],
};

const refetch = vi.fn(() => Promise.resolve());
const renderEdition = (phase: SeasonPhase = 'between', nextStart: string | null = '2027-01-07') =>
  render(
    <MemoryRouter>
      <OffseasonEdition phase={phase} nextStart={nextStart} />
    </MemoryRouter>
  );

const sectionOf = (label: string) => {
  const section = screen.getByRole('heading', { level: 2, name: label }).closest('section');
  if (!section) throw new Error(`No section "${label}"`);
  return within(section);
};

describe('OffseasonEdition', () => {
  beforeEach(() => {
    mockUseSource.mockReturnValue({ data: SOURCE, isLoading: false, refetch });
  });

  it('prints the masthead, with the next season only as far as it is known', () => {
    const { unmount } = renderEdition();
    expect(screen.getByRole('heading', { level: 1, name: 'The Offseason' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Next season starts Thursday, January 7. Live numbers come back with the first results.'
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/Jan 7/u)).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('link', { name: 'Join the League' })).toHaveAttribute('href', '/join');
    expect(screen.getByRole('link', { name: 'All past seasons' })).toHaveAttribute(
      'href',
      '/history'
    );
    unmount();

    renderEdition('between', null);
    expect(screen.getByText('Live numbers come back with the first results.')).toBeInTheDocument();
    expect(screen.queryByText(/^Back/u)).not.toBeInTheDocument();
  });

  it.each([
    ['playoffs', 'Playoffs are on. Live numbers appear after the first results.', '/playoffs'],
    ['season', 'Live numbers appear after the first results.', '/join'],
  ] as const)('is League Insights in phase %s, with no date', (phase, line, href) => {
    renderEdition(phase);
    expect(screen.getByRole('heading', { level: 1, name: 'League Insights' })).toBeInTheDocument();
    expect(screen.getByText(line)).toBeInTheDocument();
    expect(screen.queryByText(/Jan 7/u)).not.toBeInTheDocument();
    expect(document.querySelector(`a[href="${href}"]`)).not.toBeNull();
  });

  it('tells the six stories in order, and the coverage once', () => {
    renderEdition();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    ).toEqual([
      'The top title',
      'Champions',
      'Rivalries',
      'Records',
      'On the way up',
      'Close matches',
    ]);
    expect(
      screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    ).toEqual([
      'Who can stop Harbor Hawks?',
      'Harbor Hawks did it again.',
      'Dead even',
      'Numbers to beat',
      'Biggest Power Score gains',
      '17% went the distance',
    ]);
    expect(screen.getAllByText('From 2 completed seasons: Spring 2026 to Fall 2026.')).toHaveLength(
      1
    );
  });

  it('gives each division a row with its champion and record', () => {
    const owls = stat('owls', 's2', 'Intermediate', [0.5, 3, 9, 8], true);
    mockUseSource.mockReturnValue({
      data: { ...SOURCE, seasonStats: [...SOURCE.seasonStats.slice(0, 3), owls] },
      isLoading: false,
      refetch,
    });
    renderEdition();
    const champions = sectionOf('Champions');
    expect(
      champions.getAllByRole('heading', { level: 4 }).map((heading) => heading.textContent)
    ).toEqual(['Harbor Hawks', 'Quarry Owls']);
    const [top, other, ...rest] = champions.getAllByRole('listitem');
    expect(top).toHaveTextContent('Competitive');
    expect(rest).toEqual([]);
    expect(other).toHaveTextContent('Intermediate');
    expect(other).toHaveTextContent('3–9');
    expect(within(other).getByRole('link')).toHaveAttribute('href', '/teams/owls');
  });

  it('gives three champions equal billing under one headline and keeps ordinary profile links', () => {
    const teams = [...SOURCE.teams, { id: 'foxes', name: 'Field Foxes' }];
    const seasonStats = [
      ...SOURCE.seasonStats.slice(0, 3),
      stat('owls', 's2', 'Intermediate', [0.5, 3, 9, 8], true),
      stat('foxes', 's2', 'Recreational', [0.6, 6, 6, 15], true),
    ];
    mockUseSource.mockReturnValue({
      data: { ...SOURCE, teams, seasonStats },
      isLoading: false,
      refetch,
    });
    renderEdition();
    const section = sectionOf('Champions');
    expect(section.getByRole('heading', { level: 3, name: 'Three ways to win it.' })).toBeVisible();
    expect(section.getAllByRole('listitem')).toHaveLength(3);
    expect(section.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/teams/hawks',
      '/teams/owls',
      '/teams/foxes',
    ]);
  });

  it('names the champion of every season in the title strip for a screen reader', () => {
    renderEdition();
    const seasons = sectionOf('The top title').getAllByRole('listitem');
    expect(seasons.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Spring 2026: Harbor Hawks'),
      expect.stringContaining('Fall 2026: Harbor Hawks'),
    ]);
  });

  it('makes the whole rivalry ticket one link to Compare, named by its printed words', () => {
    renderEdition();
    expect(
      sectionOf('Rivalries').getByRole('link', {
        name: 'Harbor Hawks 5–5 Quarry Owls 10 decided matches Compare',
      })
    ).toHaveAttribute('href', '/compare?team1=hawks&team2=owls');
  });

  it('links the team names to their pages, but never inside a rivalry ticket', () => {
    renderEdition();
    const linksIn = (label: string) =>
      sectionOf(label)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));
    expect(linksIn('Champions')).toEqual(['/teams/hawks']);
    expect(linksIn('Records')).toContain('/teams/hawks');
    expect(linksIn('On the way up')).toEqual(['/teams/owls']);
    expect(linksIn('Rivalries')).toEqual(['/compare?team1=hawks&team2=owls']);
  });

  it('prints a team whose row is gone as plain text', () => {
    mockUseSource.mockReturnValue({
      data: { ...SOURCE, teams: SOURCE.teams.slice(1) },
      isLoading: false,
      refetch,
    });
    renderEdition();
    const champions = sectionOf('Champions');
    expect(champions.getByText('Unknown team')).toBeInTheDocument();
    expect(champions.queryByRole('link')).not.toBeInTheDocument();
  });

  it('prints a gain with both scores and this season only', () => {
    renderEdition();
    const gains = sectionOf('On the way up');
    expect(gains.getByText('+10.0')).toBeInTheDocument();
    expect(gains.getByText('3–9 in Fall 2026')).toBeInTheDocument();
    expect(gains.queryByText(/2–10/u)).not.toBeInTheDocument();
  });

  it('prints every bar as text too, the newest season first', () => {
    renderEdition();
    const [newest, oldest] = sectionOf('Close matches').getAllByRole('listitem');
    expect(newest).toHaveTextContent('Fall 202616.7%2 of 12');
    expect(oldest).toHaveTextContent('Spring 20268.3%1 of 12');
  });

  it('links to the Record Book', () => {
    renderEdition();
    expect(screen.getByRole('link', { name: /Open the Record Book/u })).toHaveAttribute(
      'href',
      '/history'
    );
  });

  it('leaves out a story with nothing to tell', () => {
    mockUseSource.mockReturnValue({
      data: { ...SOURCE, seasons: SOURCE.seasons.slice(1), regularMatches: [] },
      isLoading: false,
      refetch,
    });
    renderEdition();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    ).toEqual(['Champions', 'Records', 'Close matches']);
  });

  it('names the page while it loads', () => {
    mockUseSource.mockReturnValue({ data: undefined, isLoading: true, refetch });
    renderEdition();
    expect(screen.getByRole('heading', { level: 1, name: 'The Offseason' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Opening the league history...');
  });

  // Offline before the first read looks the same as an error: no data, not loading.
  it('says the history did not load and tries again', async () => {
    mockUseSource.mockReturnValue({ data: undefined, isLoading: false, refetch });
    renderEdition();
    expect(screen.getByRole('alert')).toHaveTextContent('The league history did not load.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('keeps "No data yet" for a league with no finished season', () => {
    mockUseSource.mockReturnValue({
      data: { ...SOURCE, seasons: [] },
      isLoading: false,
      refetch,
    });
    renderEdition('season');
    expect(screen.getByRole('heading', { level: 1, name: 'League Insights' })).toBeInTheDocument();
    expect(screen.getByText('No data yet')).toBeInTheDocument();
  });
});
