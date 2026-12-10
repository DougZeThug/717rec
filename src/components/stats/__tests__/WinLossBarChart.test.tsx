import { render, screen } from '@testing-library/react';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import WinLossBarChart from '../WinLossBarChart';

let isDarkSurface = false;
let isWinterTheme = false;
/** The fill each Bar was given, by its dataKey, from the last render. */
const barFill: Record<string, string> = {};

vi.mock('@/hooks/useIsDarkSurface', () => ({
  useIsDarkSurface: () => isDarkSurface,
}));
vi.mock('@/hooks/useSeasonalTheme', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSeasonalTheme')>()),
  useSeasonalThemeBase: () => ({ isWinterTheme }),
}));

/**
 * Recharts measures its parent, and jsdom has no layout, so `ResponsiveContainer`
 * would collapse to 0x0 and render nothing. Give it a fixed box instead; every
 * other part of the chart is the real thing.
 */
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  const Bar = (props: React.ComponentProps<typeof actual.Bar>) => {
    barFill[String(props.dataKey)] = String(props.fill);
    return <actual.Bar {...props} />;
  };
  return {
    ...actual,
    Bar,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 600, height: 220 }}>
        <actual.ResponsiveContainer width={600} height={220}>
          {children as React.ReactElement}
        </actual.ResponsiveContainer>
      </div>
    ),
  };
});

const rows = [
  { displayName: 'Tigers', wins: 5, losses: 2 },
  { displayName: 'Lions', wins: 3, losses: 4 },
];

const chartBox = (container: HTMLElement) => container.querySelector('.rounded-xl') as HTMLElement;

describe('WinLossBarChart', () => {
  beforeEach(() => {
    isDarkSurface = false;
    isWinterTheme = false;
    for (const key of Object.keys(barFill)) Reflect.deleteProperty(barFill, key);
  });

  describe('when there is nothing to plot', () => {
    it('says records come after matches, rather than drawing an empty grid', () => {
      render(<WinLossBarChart data={[]} isMobile={false} />);
      expect(screen.getByText('Records available after matches')).toBeInTheDocument();
    });

    it('treats teams with no games at all as no data', () => {
      render(
        <WinLossBarChart data={[{ displayName: 'Tigers', wins: 0, losses: 0 }]} isMobile={false} />
      );
      expect(screen.getByText('Records available after matches')).toBeInTheDocument();
    });

    it('draws the chart as soon as one team has played', () => {
      render(
        <WinLossBarChart
          data={[
            { displayName: 'Tigers', wins: 0, losses: 0 },
            { displayName: 'Lions', wins: 1, losses: 0 },
          ]}
          isMobile={false}
        />
      );
      expect(screen.queryByText('Records available after matches')).not.toBeInTheDocument();
    });
  });

  describe('for screen readers', () => {
    it('is one picture with a text summary of every team record', () => {
      render(<WinLossBarChart data={rows} isMobile={false} />);

      expect(
        screen.getByRole('img', {
          name: 'Bar chart of wins and losses by team. Tigers 5 wins, 2 losses; Lions 3 wins, 4 losses.',
        })
      ).toBeInTheDocument();
    });
  });

  describe('the surface it draws on', () => {
    it('uses the cream paper ground on a light page', () => {
      const { container } = render(<WinLossBarChart data={rows} isMobile={false} />);
      expect(chartBox(container)).toHaveStyle({ backgroundColor: '#f4f1ea' });
    });

    it('uses the dark paper ground on a dark page', () => {
      isDarkSurface = true;
      const { container } = render(<WinLossBarChart data={rows} isMobile={false} />);
      expect(chartBox(container)).toHaveStyle({ backgroundColor: '#1b1e38' });
    });

    it('keeps the white ground in winter on a light surface', () => {
      isWinterTheme = true;
      const { container } = render(<WinLossBarChart data={rows} isMobile={false} />);
      expect(chartBox(container)).toHaveStyle({ backgroundColor: '#ffffff' });
    });

    it('uses a dark ground on a dark winter page', () => {
      // The winter bug this guards: the chart used to ask whether the theme was
      // named "dark", so a winter page got a white chart.
      isWinterTheme = true;
      isDarkSurface = true;
      const { container } = render(<WinLossBarChart data={rows} isMobile={false} />);
      expect(chartBox(container)).toHaveStyle({ backgroundColor: '#1f2937' });
    });
  });

  describe('the bar colours', () => {
    it('prints wins in navy and losses in orange on paper', () => {
      render(<WinLossBarChart data={rows} isMobile={false} />);
      expect(barFill).toEqual({ wins: '#232682', losses: '#d95f00' });
    });

    it('uses periwinkle and logo orange on the dark paper ground', () => {
      isDarkSurface = true;
      render(<WinLossBarChart data={rows} isMobile={false} />);
      expect(barFill).toEqual({ wins: '#8a8eeb', losses: '#e56d12' });
    });

    it('keeps green and red bars in winter', () => {
      isWinterTheme = true;
      render(<WinLossBarChart data={rows} isMobile={false} />);
      expect(barFill).toEqual({ wins: '#10b981', losses: '#ef4444' });
    });
  });

  describe('the team names along the bottom', () => {
    it('shortens a long name but keeps the whole one available on hover', () => {
      render(
        <WinLossBarChart
          data={[{ displayName: 'Bag Fumblers United', wins: 2, losses: 1 }]}
          isMobile={false}
        />
      );

      // `title` is what a mouse hover shows, so the full name is never lost.
      expect(screen.getByText('Bag Fumblers United')).toBeInTheDocument();
      expect(screen.getByText(/^Bag Fumbler…$/u)).toBeInTheDocument();
    });

    it('shortens names harder on a phone, where there is less room', () => {
      render(
        <WinLossBarChart
          data={[{ displayName: 'Bag Fumblers United', wins: 2, losses: 1 }]}
          isMobile
        />
      );
      expect(screen.getByText(/^Bag Fu…$/u)).toBeInTheDocument();
    });

    it('leaves a name that already fits alone', () => {
      render(<WinLossBarChart data={rows} isMobile={false} />);
      // Twice: once as the drawn label, once as the hover title. Both are the
      // whole name, and nothing is elided.
      expect(screen.getAllByText('Tigers')).toHaveLength(2);
      expect(screen.queryByText(/…/u)).not.toBeInTheDocument();
    });
  });

  // The names were 10px on a phone and 11px on a desktop, and the scale 11px:
  // all under the 12px floor for text a reader needs. A phone shows 5 teams, so
  // at 320px the slanted 12px names still do not touch.
  describe('text size', () => {
    it.each([true, false])('draws the names and the scale at 12px (phone: %s)', (isMobile) => {
      const { container } = render(<WinLossBarChart data={rows} isMobile={isMobile} />);

      const names = container.querySelectorAll('text[transform="rotate(-24)"]');
      const scale = container.querySelectorAll(
        '.recharts-yAxis-tick-labels .recharts-cartesian-axis-tick-value'
      );
      expect(names).toHaveLength(2);
      expect(scale.length).toBeGreaterThan(0);
      for (const tick of [...names, ...scale]) expect(tick).toHaveAttribute('font-size', '12');
    });
  });
});
