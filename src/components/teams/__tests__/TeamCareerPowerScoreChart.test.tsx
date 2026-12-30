import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SeasonPowerScoreData } from '@/types/teamCareerPowerScore';

import TeamCareerPowerScoreChart, {
  CustomLabel,
  CustomTooltip,
} from '../TeamCareerPowerScoreChart';

let isDarkSurface = false;
let isMobile = false;
let query: { data: SeasonPowerScoreData[] | undefined; isLoading: boolean } = {
  data: undefined,
  isLoading: false,
};

vi.mock('@/hooks/useIsDarkSurface', () => ({ useIsDarkSurface: () => isDarkSurface }));
vi.mock('@/hooks/useMobile', () => ({ useIsMobile: () => isMobile }));
vi.mock('@/hooks/useTeamCareerPowerScore', () => ({
  useTeamCareerPowerScore: () => query,
}));
/** The seasons with a result that changed after they closed. */
let corrected: string[] = [];
let isChecking = false;
vi.mock('@/hooks/teams/seasonBreakdown', () => ({
  useTeamSeasonBreakdown: () => ({
    advancedStats: isChecking
      ? undefined
      : {
          seasons: corrected.map((seasonId) => ({
            seasonId,
            correction: { hasRecord: true, hasGames: true },
          })),
        },
    isLoading: isChecking,
  }),
}));

/** jsdom has no layout, so the responsive box would collapse to nothing. */
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <actual.ResponsiveContainer width={600} height={300}>
        {children as React.ReactElement}
      </actual.ResponsiveContainer>
    ),
  };
});

const season = (overrides: Partial<SeasonPowerScoreData> = {}): SeasonPowerScoreData => ({
  seasonId: 'summer-1',
  seasonName: 'Summer 1 2026',
  powerScore: 72,
  playoffRank: null,
  divisionName: 'Competitive',
  isChampion: false,
  isRunnerUp: false,
  isTop3: false,
  ...overrides,
});

describe('TeamCareerPowerScoreChart', () => {
  beforeEach(() => {
    isDarkSurface = false;
    isMobile = false;
    query = { data: [season()], isLoading: false };
    corrected = [];
    isChecking = false;
  });

  it('shows placeholders while the seasons are still loading', () => {
    query = { data: undefined, isLoading: true };
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    // The shared Skeleton primitive, which shimmers rather than pulses.
    expect(container.querySelectorAll('.paper-skel').length).toBeGreaterThan(0);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('shows nothing at all for a team with no seasons, rather than an empty chart', () => {
    query = { data: [], isLoading: false };
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    expect(container).toBeEmptyDOMElement();
  });

  it('gives the chart a text summary, saying so when a season has no score', () => {
    query = {
      data: [
        season({ seasonName: 'Summer 1 2026', powerScore: 72.25 }),
        season({ seasonName: 'Fall 2026', powerScore: null }),
      ],
      isLoading: false,
    };
    render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    expect(
      screen.getByRole('img', {
        name: "Line chart of this team's power score by season. Summer 1 2026 72.3; Fall 2026 no score.",
      })
    ).toBeInTheDocument();
  });

  it('names the three divisions in its key', () => {
    render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    expect(screen.getByText('Competitive')).toBeInTheDocument();
    expect(screen.getByText('Intermediate')).toBeInTheDocument();
    expect(screen.getByText('Recreational')).toBeInTheDocument();
  });

  it('colours the key differently on a dark page', () => {
    const swatches = (c: HTMLElement) =>
      Array.from(c.querySelectorAll('.size-3.rounded-full')).map(
        (el) => (el as HTMLElement).style.backgroundColor
      );

    const light = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);
    const lightColours = swatches(light.container);
    light.unmount();

    // A dark page must get the dark palette, not the light one.
    isDarkSurface = true;
    const dark = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    expect(swatches(dark.container)).not.toEqual(lightColours);
  });

  it('plots a point for each season that has a score', () => {
    query = {
      data: [season(), season({ seasonName: 'Summer 2 2026', powerScore: 80 })],
      isLoading: false,
    };
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    // Two seasons, so two dots on the line.
    expect(container.querySelectorAll('circle[stroke="white"]')).toHaveLength(2);
  });

  it('skips a season the team has no score for, leaving a gap in the line', () => {
    query = {
      data: [season(), season({ seasonName: 'Summer 2 2026', powerScore: null })],
      isLoading: false,
    };
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    expect(container.querySelectorAll('circle[stroke="white"]')).toHaveLength(1);
  });

  it('does not draw the old score of a season with a corrected result, and says why', () => {
    query = {
      data: [season(), season({ seasonId: 'fall', seasonName: 'Fall 2026', powerScore: 81 })],
      isLoading: false,
    };
    corrected = ['fall'];
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    expect(container.querySelectorAll('circle[stroke="white"]')).toHaveLength(1);
    expect(
      screen.getByRole('img', { name: /Summer 1 2026 72\.0; Fall 2026 under review\./u })
    ).toBeInTheDocument();
    expect(screen.getByText(/^Power Score under review: Fall 2026\./u)).toBeInTheDocument();
    expect(container).not.toHaveTextContent('81');
  });

  it('waits for the check of the results before it draws a score', () => {
    isChecking = true;
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelectorAll('.paper-skel').length).toBeGreaterThan(0);
  });

  it.each([
    { device: 'phone', mobile: true, left: '32' },
    { device: 'desktop', mobile: false, left: '6' },
  ])('keeps $left px free left of the y axis on a $device', ({ mobile, left }) => {
    isMobile = mobile;
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    // The y axis box starts at the chart's left margin. On a phone the margin holds the
    // first season name, which slants to the left of the plot.
    const yAxisLine = container.querySelector(
      'line[orientation="left"].recharts-cartesian-axis-line'
    );
    expect(yAxisLine).toHaveAttribute('x', left);
  });

  it('centres the y axis title with the svg text-anchor attribute', () => {
    const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);

    // The attribute, not a CSS style: Recharts reads the label's own textAnchor and sets
    // it as the attribute. Its default for this label is 'start', which runs the turned
    // title off the top of the short phone chart.
    const title = Array.from(container.querySelectorAll('svg text')).find(
      (el) => el.textContent === 'Power Score'
    );
    expect(title).toHaveAttribute('text-anchor', 'middle');
  });

  it('folds itself into a collapsible section when it is not standalone', () => {
    // The section heading reads the route for its seasonal styling.
    render(
      <MemoryRouter>
        <TeamCareerPowerScoreChart teamId="t1" />
      </MemoryRouter>
    );
    expect(screen.getByText('Career Power Score Trend')).toBeInTheDocument();
  });

  describe('line and top-3 ring colours', () => {
    const lineStroke = (container: HTMLElement) =>
      container.querySelector('.recharts-line-curve')?.getAttribute('stroke');
    const ringStroke = (container: HTMLElement) =>
      container.querySelector('circle[r="10"]')?.getAttribute('stroke');

    beforeEach(() => {
      query = {
        data: [season({ isTop3: true }), season({ seasonName: 'Fall 2026', powerScore: 80 })],
        isLoading: false,
      };
    });

    it('draws a navy line and an orange top-3 ring on light paper', () => {
      const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);
      expect(lineStroke(container)).toBe('#232682');
      expect(ringStroke(container)).toBe('#d95f00');
    });

    it('names the playoff place in the spoken chart summary', () => {
      query = {
        data: [
          season({ playoffRank: 1, isChampion: true, isTop3: true }),
          season({ seasonName: 'Fall 2026', powerScore: 80 }),
        ],
        isLoading: false,
      };
      render(<TeamCareerPowerScoreChart teamId="t1" standalone />);
      const chart = screen.getByRole('img', { name: /power score by season/i });
      expect(chart.getAttribute('aria-label')).toMatch(/, Champion/);
      expect(chart.getAttribute('aria-label')).toMatch(/Fall 2026 80\.0(?!, )/);
    });

    it('draws a periwinkle line on dark paper', () => {
      isDarkSurface = true;
      const { container } = render(<TeamCareerPowerScoreChart teamId="t1" standalone />);
      expect(lineStroke(container)).toBe('#8a8eeb');
    });
  });

  describe('playoff placements', () => {
    const tooltipFor = (data: SeasonPowerScoreData) =>
      render(
        <CustomTooltip
          active
          payload={[
            { payload: data } as unknown as NonNullable<
              React.ComponentProps<typeof CustomTooltip>['payload']
            >[number],
          ]}
        />
      );
    const labelFor = (data: SeasonPowerScoreData) =>
      render(
        <svg>
          <CustomLabel x={50} y={50} payload={data} />
        </svg>
      );

    it('prints a seal over a top-3 season', () => {
      const { container } = labelFor(season({ playoffRank: 1, isChampion: true }));
      expect(container.querySelector('foreignObject [data-paper-badge="seal"]')).not.toBeNull();
      expect(container).not.toHaveTextContent('🏆');
    });

    it('prints the place for a season outside the top 3', () => {
      const { container } = labelFor(season({ playoffRank: 5 }));
      expect(container).toHaveTextContent('5th');
    });

    it('prints nothing above a season with no playoff place', () => {
      const { container } = labelFor(season());
      expect(container.querySelector('text, foreignObject')).toBeNull();
    });

    it('names the place with a seal in the tooltip', () => {
      const { container } = tooltipFor(season({ playoffRank: 2, isRunnerUp: true }));
      expect(screen.getByText('Runner-up')).toBeInTheDocument();
      expect(container.querySelector('[data-paper-badge="seal"]')).not.toBeNull();
      expect(container).not.toHaveTextContent('🥈');
    });

    it('names third and lower places in the tooltip', () => {
      tooltipFor(season({ playoffRank: 3 }));
      expect(screen.getByText('3rd Place')).toBeInTheDocument();
      tooltipFor(season({ playoffRank: 6 }));
      expect(screen.getByText('6th Place')).toBeInTheDocument();
    });

    it('shows nothing when the tooltip is not active', () => {
      const { container } = render(<CustomTooltip active={false} />);
      expect(container).toBeEmptyDOMElement();
    });
  });
});
