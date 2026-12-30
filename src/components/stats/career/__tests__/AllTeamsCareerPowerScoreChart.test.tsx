import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TeamCareerData } from '@/hooks/useAllTeamsCareerPowerScores';
import type { RecordBookSource } from '@/utils/history/recordBook';

import { AllTeamsCareerPowerScoreChart } from '../AllTeamsCareerPowerScoreChart';

let isDarkSurface = false;
let isMobile = false;
let resolvedTheme = 'light';
let query: {
  data: TeamCareerData[] | undefined;
  isPending: boolean;
  isLoading?: boolean;
  isError?: boolean;
  refetch?: () => void;
} = {
  data: undefined,
  isPending: false,
};
let source: RecordBookSource | undefined;
const askedWith: Array<{ enabled?: boolean } | undefined> = [];

vi.mock('@/hooks/useIsDarkSurface', () => ({ useIsDarkSurface: () => isDarkSurface }));
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => isMobile }));
vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme }) }));
vi.mock('@/hooks/useAllTeamsCareerPowerScores', () => ({
  useAllTeamsCareerPowerScores: (options?: { enabled?: boolean }) => {
    askedWith.push(options);
    return query;
  },
}));

vi.mock('@/hooks/history/useRecordBookSource', () => ({
  useRecordBookSource: () => ({ data: source }),
}));

/** jsdom has no layout, so the responsive box would collapse to nothing. */
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <actual.ResponsiveContainer width={800} height={400}>
        {children as React.ReactElement}
      </actual.ResponsiveContainer>
    ),
  };
});

/** Radix drives the collapsible and the team picker. */
beforeAll(() => {
  HTMLElement.prototype.setPointerCapture = vi.fn();
  HTMLElement.prototype.releasePointerCapture = vi.fn();
  HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  HTMLElement.prototype.scrollIntoView = vi.fn();

  // The picker's popover watches its trigger for size changes. jsdom has no
  // layout, so nothing ever resizes and a no-op observer is enough.
  globalThis.ResizeObserver ??= class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  } as unknown as typeof ResizeObserver;
});

const teamCareer = (id: string, name: string, scores: Array<number | null>): TeamCareerData => ({
  teamId: id,
  teamName: name,
  divisionName: 'Competitive',
  seasonData: scores.map((powerScore, i) => ({
    seasonId: `s${i + 1}`,
    seasonName: `Season ${i + 1}`,
    powerScore,
    seasonOrder: i + 1,
  })),
});

const renderChart = () =>
  render(
    <MemoryRouter>
      <AllTeamsCareerPowerScoreChart />
    </MemoryRouter>
  );

const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByText('Career Power Score Trends'));
};

describe('AllTeamsCareerPowerScoreChart', () => {
  beforeEach(() => {
    isDarkSurface = false;
    isMobile = false;
    source = undefined;
    resolvedTheme = 'light';
    query = {
      // power_score is stored as a fraction; the chart plots it out of 100.
      data: [teamCareer('t1', 'Tigers', [0.7, 0.75]), teamCareer('t2', 'Lions', [0.6, 0.65])],
      isPending: false,
    };
  });

  // The card starts closed, so while the seasons load it holds the closed
  // card's own size. A tall grey box here shrank to the header when the data
  // came and pulled Career Statistics up the page (Standings layout shift).
  // The card starts closed and reads nothing: three reads used to compete with
  // the Standings rows on a slow phone for a chart nobody had opened.
  it('asks for nothing until the card is opened', async () => {
    const user = userEvent.setup();
    askedWith.length = 0;
    renderChart();

    expect(askedWith.every((options) => options?.enabled === false)).toBe(true);
    expect(screen.getByText('Career Power Score Trends')).toBeInTheDocument();

    await open(user);
    expect(askedWith.at(-1)).toEqual({ enabled: true });
  });

  it('shows a loading block inside the opened card while the seasons load', async () => {
    const user = userEvent.setup();
    query = { data: undefined, isPending: true, isLoading: true };
    renderChart();

    await open(user);
    expect(screen.getByRole('status', { name: 'Loading the career chart' })).toBeInTheDocument();
  });

  // Offline, the read waits paused: isPending stays true but isLoading is
  // false. The card must still show the loading block, not a blank panel.
  it('keeps the loading block while the read waits for a connection', async () => {
    const user = userEvent.setup();
    query = { data: undefined, isPending: true, isLoading: false };
    renderChart();

    await open(user);
    expect(screen.getByRole('status', { name: 'Loading the career chart' })).toBeInTheDocument();
  });

  it('says so in the opened card when no team has a career yet', async () => {
    const user = userEvent.setup();
    query = { data: [], isPending: false };
    renderChart();

    await open(user);
    expect(screen.getByText('No season Power Scores yet.')).toBeInTheDocument();
  });

  it('offers Try again in the opened card when the read failed', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn();
    query = { data: undefined, isPending: false, isError: true, refetch };
    renderChart();

    await open(user);
    await user.click(screen.getByRole('button', { name: /Try again/ }));
    expect(refetch).toHaveBeenCalled();
  });

  it('starts collapsed, so the page is not dominated by a chart nobody asked for', () => {
    renderChart();

    expect(screen.getByText('Career Power Score Trends')).toBeInTheDocument();
    expect(
      screen.queryByText('Select teams above to highlight their trends')
    ).not.toBeInTheDocument();
  });

  // Recharts is about 100 KB gzipped: a closed card must not draw (or load) it.
  it('draws no chart until the card is opened', async () => {
    const user = userEvent.setup();
    const { container } = renderChart();

    expect(container.querySelector('.recharts-wrapper')).toBeNull();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();

    await open(user);

    expect(await screen.findByRole('group')).toBeInTheDocument();
  });

  // Recharts' default anchor for this turned title is 'start', which ran it off
  // the top of the chart ("Power Sco" at 390px), in a grey of 3.2:1 on the
  // paper. Same fix as the team page chart: centred, in the ink colour.
  it('centres the y axis title and prints it in ink', async () => {
    const user = userEvent.setup();
    const { container } = renderChart();
    await open(user);
    await screen.findByRole('group');

    const title = Array.from(container.querySelectorAll('svg text')).find(
      (el) => el.textContent === 'Power Score'
    );
    expect(title).toHaveAttribute('text-anchor', 'middle');
    expect(title).toHaveStyle({ fill: 'currentColor' });
  });

  // The h2 wraps the button. A heading inside a button is not announced as a
  // heading, so screen-reader users could not jump to this section.
  it('puts the title in an h2 that wraps the collapse button', () => {
    renderChart();

    const heading = screen.getByRole('heading', { level: 2, name: 'Career Power Score Trends' });
    const button = screen.getByRole('button', { name: 'Career Power Score Trends' });
    expect(heading).toContainElement(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
  });

  // The phone header is about 41px tall: the trigger grows its tap area to 44px.
  it('gives the header a 44px tap area', () => {
    renderChart();

    expect(screen.getByText('Career Power Score Trends').closest('button')).toHaveClass(
      'hit-area-44'
    );
  });

  it('opens to the chart and a prompt to pick teams', async () => {
    const user = userEvent.setup();
    renderChart();

    await open(user);

    expect(screen.getByText('Select teams above to highlight their trends')).toBeInTheDocument();
  });

  it('gives the chart a text summary with the counts and the latest season scores', async () => {
    const user = userEvent.setup();
    renderChart();

    await open(user);

    expect(
      // A group, not an img, so the team links in the tooltip stay reachable.
      // find, not get: the chart code loads only once the card opens.
      await screen.findByRole('group', {
        name: 'Line chart of career power scores across 2 seasons for 2 teams. Scores in the latest season, Season 2, highest first: Tigers 75.0; Lions 65.0.',
      })
    ).toBeInTheDocument();
  });

  it('leaves out a score that a later correction made old, and says so', async () => {
    const user = userEvent.setup();
    const row = (teamId: string, matchWins: number, matchLosses: number, powerScore: number) => ({
      teamId,
      seasonId: 's2',
      champion: false,
      divisionName: 'Competitive',
      matchWins,
      matchLosses,
      gameWins: matchWins * 2,
      gameLosses: matchLosses * 2,
      powerScore,
    });
    source = {
      seasons: [
        {
          id: 's2',
          name: 'Season 2',
          startDate: null,
          endDate: null,
          isActive: false,
          playoffsActive: false,
        },
      ],
      teams: [],
      brackets: [],
      playoffMatches: [],
      // The Tigers' win was corrected to a loss after the season closed.
      seasonStats: [row('t1', 1, 0, 0.75), row('t2', 0, 1, 0.65)],
      regularMatches: [
        {
          id: 'm1',
          seasonId: 's2',
          date: null,
          team1Id: 't1',
          team2Id: 't2',
          winnerId: 't2',
          games: [0, 2],
        },
      ],
    };
    renderChart();
    await open(user);

    expect(
      screen.getByText('Power Score under review: Tigers (Season 2), Lions (Season 2).')
    ).toBeInTheDocument();
    expect(await screen.findByRole('group')).not.toHaveAccessibleName(/75\.0|65\.0/);
  });

  it('draws one line per team', async () => {
    const user = userEvent.setup();
    const { container } = renderChart();

    await open(user);

    await waitFor(() => {
      expect(container.querySelectorAll('.recharts-line').length).toBe(2);
    });
  });

  it('lists every team in the picker, in alphabetical order', async () => {
    const user = userEvent.setup();
    renderChart();

    await open(user);
    await user.click(screen.getByRole('combobox'));

    const options = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(options).toEqual(['Lions', 'Tigers']);
  });

  it('names the highlighted teams underneath, linking each to its page', async () => {
    const user = userEvent.setup();
    renderChart();

    await open(user);
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Tigers' }));

    const link = await screen.findByRole('link', { name: 'Tigers' });
    expect(link).toHaveAttribute('href', '/teams/tigers');
    expect(
      screen.queryByText('Select teams above to highlight their trends')
    ).not.toBeInTheDocument();
  });

  describe('the tooltip', () => {
    /**
     * Recharts' accessibility layer: focus the plot, then walk it with the
     * arrow keys. No mouse, and no made-up pixel coordinates — which also
     * means this covers the keyboard route a screen-reader user takes.
     */
    const pointAtASeason = async (container: HTMLElement) => {
      // The chart code loads only once the card opens.
      const wrapper = await waitFor(() => {
        const found = container.querySelector('.recharts-wrapper');
        expect(found).not.toBeNull();
        return found as HTMLElement;
      });
      fireEvent.focus(wrapper);
      fireEvent.keyDown(wrapper, { key: 'ArrowRight' });
      await waitFor(() => {
        expect(container.querySelector('.recharts-tooltip-wrapper')?.innerHTML).not.toBe('');
      });
      return container.querySelector('.recharts-tooltip-wrapper') as HTMLElement;
    };

    it('names the season and every team, best score first', async () => {
      const user = userEvent.setup();
      const { container } = renderChart();

      await open(user);
      const tip = await pointAtASeason(container);

      expect(tip).toHaveTextContent('Season 2');
      // The fraction is shown out of 100, and the leader is listed first.
      expect(Array.from(tip.querySelectorAll('p.text-xs')).map((p) => p.textContent)).toEqual([
        'Tigers: 75.0',
        'Lions: 65.0',
      ]);
    });

    it('links each team in the tooltip to its own page', async () => {
      const user = userEvent.setup();
      const { container } = renderChart();

      await open(user);
      const tip = await pointAtASeason(container);

      expect(within(tip).getByText('Tigers').closest('a')).toHaveAttribute('href', '/teams/tigers');
      expect(within(tip).getByText('Lions').closest('a')).toHaveAttribute('href', '/teams/lions');
    });

    it('keeps a tap on a tooltip team link from reaching the chart', async () => {
      const user = userEvent.setup();
      const { container } = renderChart();

      await open(user);
      const tip = await pointAtASeason(container);
      // React handles clicks at its root, so a stopped click never reaches
      // the document above it.
      const pageClick = vi.fn();
      document.addEventListener('click', pageClick);

      fireEvent.click(within(tip).getByText('Tigers'));
      document.removeEventListener('click', pageClick);

      expect(pageClick).not.toHaveBeenCalled();
    });

    it('narrows to the highlighted teams once some are picked', async () => {
      const user = userEvent.setup();
      const { container } = renderChart();

      await open(user);
      await user.click(screen.getByRole('combobox'));
      await user.click(await screen.findByRole('option', { name: 'Tigers' }));
      await user.keyboard('{Escape}');

      const tip = await pointAtASeason(container);

      expect(tip).toHaveTextContent('Tigers');
      expect(tip).not.toHaveTextContent('Lions');
    });
  });

  it('shows no description line on a wide screen or a phone', () => {
    const wide = renderChart();
    expect(screen.getByText('Career Power Score Trends')).toBeInTheDocument();
    expect(
      screen.queryByText('Compare team performance across multiple seasons')
    ).not.toBeInTheDocument();
    wide.unmount();

    isMobile = true;
    renderChart();
    expect(screen.getByText('Career Power Score Trends')).toBeInTheDocument();
    expect(
      screen.queryByText('Compare team performance across multiple seasons')
    ).not.toBeInTheDocument();
  });

  it('clears the light-theme wash only in the light theme', () => {
    const light = renderChart();
    const lightCard = light.container.querySelector('.border-t-2') as HTMLElement;
    expect(lightCard.className).toContain('bg-none');
    expect(lightCard.className).toContain('border-border');
    light.unmount();

    resolvedTheme = 'dark';
    const dark = renderChart();
    const darkCard = dark.container.querySelector('.border-t-2') as HTMLElement;
    expect(darkCard.className).not.toContain('bg-none');
    expect(darkCard.className).toContain('border-border');
  });
});
