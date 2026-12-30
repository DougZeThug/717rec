import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RecordBookSource, RecordSeasonStat } from '@/utils/history/recordBook';
import type { SeasonPhase } from '@/utils/schedule/nightOutlook';
import type { TitleLine } from '@/utils/seasonCard/titleLine';

const mockUseSource = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/history/useRecordBookSource', () => ({
  useRecordBookSource: (enabled: boolean) => mockUseSource(enabled),
}));

const mockTitleLines = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/history/useTitleLines', () => ({
  useTitleLines: (...args: unknown[]) => mockTitleLines(...args) as Record<string, TitleLine>,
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

/**
 * Two finished seasons that give every one of the six stories something to say.
 * The ten rivalry matches are from an older season with no records of its own.
 */
const SOURCE: RecordBookSource = {
  seasons: [
    season('s0', 'Fall 2025', '2025-09-04'),
    season('s1', 'Spring 2026', '2026-03-05'),
    season('s2', 'Fall 2026', '2026-09-03'),
  ],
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
    seasonId: 's0',
    date: `2025-09-${10 + index}T23:00:00Z`,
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
    mockTitleLines.mockReturnValue({});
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

  describe('opened by the link to the rivalries', () => {
    const heading = () => screen.queryByRole('heading', { level: 2, name: 'Rivalries' });
    const scrollTo = vi.fn();
    const edition = (hasReaderMoved = false) => (
      <MemoryRouter initialEntries={['/insights#rivalries']}>
        <OffseasonEdition phase="between" nextStart={null} hasReaderMoved={hasReaderMoved} />
      </MemoryRouter>
    );
    /** The jump waits two frames. */
    const twoFrames = () => new Promise((resolve) => setTimeout(resolve, 60));
    beforeEach(() => {
      // The jump leaves a note on the browser's entry: each test starts as a new tab.
      window.history.replaceState(null, '');
      Element.prototype.scrollIntoView = scrollTo;
    });

    it('lands on the heading at once when the results are here', async () => {
      render(edition());
      await waitFor(() => expect(heading()).toHaveFocus());
      expect(scrollTo.mock.contexts[0]).toBe(heading());
    });

    it('waits for the results', async () => {
      mockUseSource.mockReturnValue({ data: undefined, isLoading: true, refetch });
      const { rerender } = render(edition());
      await twoFrames();
      expect(scrollTo).not.toHaveBeenCalled();
      mockUseSource.mockReturnValue({ data: SOURCE, isLoading: false, refetch });
      rerender(edition());
      await waitFor(() => expect(heading()).toHaveFocus());
    });

    it('leaves a reader who moved, and a page without rivalries, where they are', async () => {
      const { unmount } = render(edition(true));
      await twoFrames();
      expect(heading()).not.toHaveFocus();
      unmount();
      const data = { ...SOURCE, regularMatches: [] };
      mockUseSource.mockReturnValue({ data, isLoading: false, refetch });
      render(edition());
      await twoFrames();
      expect(heading()).not.toBeInTheDocument();
      expect(scrollTo).not.toHaveBeenCalled();
    });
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

  describe('with more than one champion', () => {
    const owls = stat('owls', 's2', 'Intermediate', [0.5, 3, 9, 8], true);
    const rows = () => sectionOf('Champions').getAllByRole('listitem');
    beforeEach(() => {
      mockUseSource.mockReturnValue({
        data: { ...SOURCE, seasonStats: [...SOURCE.seasonStats.slice(0, 3), owls] },
        isLoading: false,
        refetch,
      });
    });

    it('gives each one the same row: division, name, how it was won and record', () => {
      mockTitleLines.mockReturnValue({
        hawks: { kind: 'story', text: 'Two finals for title No. 2.' },
        owls: { kind: 'plain' },
      });
      renderEdition();
      expect(mockTitleLines).toHaveBeenCalledWith('s2', ['hawks', 'owls'], SOURCE.teams, []);
      expect(
        sectionOf('Champions').getByRole('heading', { level: 3, name: 'Two ways to win it.' })
      ).toBeInTheDocument();
      const [hawk, owl, ...rest] = rows();
      expect(rest).toEqual([]);
      expect(hawk).toHaveTextContent('CompetitiveHarbor HawksTwo finals for title No. 2.9–3');
      expect(within(hawk).getByRole('link')).toHaveAttribute('href', '/teams/hawks');
      // No story in the results: the count of titles stands.
      expect(owl).toHaveTextContent('IntermediateQuarry OwlsFirst title on record3–9');
      expect(within(owl).getByRole('link')).toHaveAttribute('href', '/teams/owls');
    });

    it('takes a title that the playoff results do not hold out of every story', () => {
      mockTitleLines.mockReturnValue({ hawks: { kind: 'doubt' }, owls: { kind: 'plain' } });
      renderEdition();
      const champions = sectionOf('Champions');
      expect(champions.getByRole('heading', { level: 3 })).toHaveTextContent('Fall 2026 champions');
      expect(rows().map((item) => item.textContent)).toEqual([
        expect.stringContaining('Quarry Owls'),
        'Competitive result under review',
      ]);
      expect(champions.queryByRole('link', { name: /Harbor Hawks/u })).not.toBeInTheDocument();
      expect(champions.queryByText('9–3')).not.toBeInTheDocument();

      const race = sectionOf('The top title');
      expect(race.getByRole('heading', { level: 3 })).toHaveTextContent(
        'The race for the top title'
      );
      expect(race.getByText(/One result is under review/u)).toBeInTheDocument();
      // The verified title stays; the other season keeps its place with nobody in it.
      expect(race.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        expect.stringContaining('Spring 2026: Harbor Hawks'),
        'Fall 2026: Under review',
      ]);
      expect(screen.queryByText(/Who can stop/u)).not.toBeInTheDocument();
      expect(screen.queryByText(/2 of 2/u)).not.toBeInTheDocument();
      // The rows of the read stay the same, so it is not asked twice.
      expect(mockTitleLines).toHaveBeenLastCalledWith('s2', ['hawks', 'owls'], SOURCE.teams, []);
    });

    it('keeps the place of the line while the results are read', () => {
      mockTitleLines.mockReturnValue(undefined);
      renderEdition();
      for (const row of rows()) expect(row).toHaveTextContent('Loading how the title was won');
      expect(sectionOf('Champions').queryByText(/on record/u)).not.toBeInTheDocument();
    });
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
        name: 'Harbor Hawks 5–5 Quarry Owls 10 decisions Compare',
      })
    ).toHaveAttribute('href', '/compare?team1=hawks&team2=owls');
  });

  it.each([
    [true, '10 decisions · 1 tie'],
    [false, '10 decisions'],
  ])('counts a match without a winner as a tie only when it is one (%s)', (isLevel, count) => {
    const [match] = SOURCE.regularMatches;
    const regularMatches = [
      ...SOURCE.regularMatches,
      { ...match, id: 'none', winnerId: null, isLevel },
    ];
    mockUseSource.mockReturnValue({ data: { ...SOURCE, regularMatches }, isLoading: false });
    renderEdition();
    const rivalries = sectionOf('Rivalries');
    expect(rivalries.getByRole('link')).toHaveAccessibleName(
      `Harbor Hawks 5–5 Quarry Owls ${count} Compare`
    );
    expect(
      rivalries.getByText('All-time, playoffs included. At least 10 matches with a winner.')
    ).toBeInTheDocument();
  });

  describe('after a result of the last season was corrected', () => {
    /** Fall as played: twelve matches. The Hawks' stored 9–3 has one win too many. */
    const played = (hawkWins: number, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        id: `fall${index}`,
        seasonId: 's2',
        date: `2026-09-${10 + index}T23:00:00Z`,
        team1Id: 'hawks',
        team2Id: 'owls',
        winnerId: index < hawkWins ? 'hawks' : 'owls',
      }));
    const show = (hawkWins: number, count: number, seasonStats = SOURCE.seasonStats.slice(2)) => {
      const regularMatches = played(hawkWins, count);
      mockUseSource.mockReturnValue({
        data: { ...SOURCE, seasonStats, regularMatches },
        isLoading: false,
      });
      return renderEdition();
    };
    const inRecords = (label: string) =>
      sectionOf('Records')
        .getAllByRole('listitem')
        .find((item) => item.textContent.includes(label));

    it('prints the corrected wins, and the Power Score as under review', () => {
      show(8, 12);
      expect(inRecords('Match wins')).toHaveTextContent('8');
      expect(inRecords('Match wins')).not.toHaveTextContent('9');
      expect(inRecords('Power Score')).toBeUndefined();
      expect(
        sectionOf('Records').getByText(
          'Under review: Power Score. A result changed after its season closed.'
        )
      ).toBeInTheDocument();
      expect(sectionOf('Champions').getByText('8–4')).toBeInTheDocument();
      expect(screen.queryByText('9–3')).not.toBeInTheDocument();
    });

    it('names no holder and no champion record that the results deny and cannot replace', () => {
      show(7, 11);
      expect(sectionOf('Records').queryAllByRole('listitem')).toHaveLength(0);
      expect(
        sectionOf('Records').getByText(/^Under review: Straight wins, Power Score, Match wins\./u)
      ).toBeInTheDocument();
      expect(sectionOf('Champions').getByRole('listitem')).not.toHaveTextContent(/\d–\d/u);
    });

    it('says nothing of a review when the season agrees with its results', () => {
      show(9, 12);
      expect(inRecords('Match wins')).toHaveTextContent('9');
      expect(inRecords('Power Score')).toHaveTextContent('70.0');
      expect(screen.queryByText(/under review/iu)).not.toBeInTheDocument();
    });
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
      '/history#record-book'
    );
  });

  it('leaves out a story with nothing to tell', () => {
    mockUseSource.mockReturnValue({
      data: { ...SOURCE, seasons: SOURCE.seasons.slice(2), regularMatches: [] },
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
