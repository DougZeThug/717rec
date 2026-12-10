import { useIsDarkSurface } from '@/hooks/useIsDarkSurface';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';

export interface ChartColors {
  background: string;
  gridColor: string;
  textColor: string;
  mutedTextColor: string;
  powerScore: {
    bar: string;
    highlight: string;
    background: string;
  };
  winLoss: {
    win: string;
    loss: string;
    text: string;
  };
  /** Colours for bars or lines told apart only by order (no meaning). */
  series: string[];
}

// Quiet paper (every theme but winter): ink, logo navy and logo orange.
const PAPER_INK = '#16182f';
const PAPER_CREAM = '#f4f1ea';
const PAPER_NAVY = '#232682';
const PAPER_ORANGE = '#e56d12';
const PAPER_PERIWINKLE = '#8a8eeb'; // navy that reads on the dark ground

const getPaperChartColors = (isDarkSurface: boolean): ChartColors => ({
  background: isDarkSurface ? '#1b1e38' : PAPER_CREAM,
  gridColor: isDarkSurface ? 'rgba(244, 241, 234, 0.18)' : 'rgba(22, 24, 47, 0.18)',
  textColor: isDarkSurface ? PAPER_CREAM : PAPER_INK,
  mutedTextColor: isDarkSurface ? 'rgba(244, 241, 234, 0.7)' : 'rgba(22, 24, 47, 0.7)',
  powerScore: {
    bar: isDarkSurface ? PAPER_PERIWINKLE : PAPER_NAVY,
    // Darker orange on cream, so the top bar reaches 3:1 against the ground.
    highlight: isDarkSurface ? PAPER_ORANGE : '#d95f00',
    background: isDarkSurface ? '#1b1e38' : PAPER_CREAM,
  },
  // Wins print in navy, losses in logo orange (Doug, Dec 2026: no stray
  // green or purple on paper). The legend and tooltip name each bar.
  winLoss: {
    win: isDarkSurface ? PAPER_PERIWINKLE : PAPER_NAVY,
    loss: isDarkSurface ? PAPER_ORANGE : '#d95f00',
    text: isDarkSurface ? PAPER_CREAM : PAPER_INK,
  },
  series: isDarkSurface
    ? [PAPER_PERIWINKLE, PAPER_ORANGE, PAPER_CREAM, '#b4b8ff', '#f2a46a', '#9a9cb0']
    : [PAPER_NAVY, PAPER_ORANGE, PAPER_INK, PAPER_PERIWINKLE, '#f2a46a', '#6b6d80'],
});

/**
 * Chart colours for a light or a dark page.
 *
 * Recharts takes colours as props, not as classes, so these cannot be CSS
 * tokens. Kept pure and separate from the hook so a test can check both
 * surfaces without a Router or a ThemeProvider — the same split
 * `fullRankingsStyles.ts` uses.
 */
const getClassicChartColors = (isDarkSurface: boolean): ChartColors => ({
  background: isDarkSurface ? '#1f2937' : '#ffffff',
  gridColor: isDarkSurface ? '#374151' : '#e5e7eb',
  textColor: isDarkSurface ? '#e5e7eb' : '#334155',
  mutedTextColor: isDarkSurface ? '#9ca3af' : '#64748b',
  powerScore: {
    bar: '#a288f5',
    highlight: '#805fff',
    background: isDarkSurface ? '#26282d' : '#f1f0fb',
  },
  winLoss: {
    win: '#10b981',
    loss: '#ef4444',
    text: isDarkSurface ? '#e5e7eb' : '#334155',
  },
  series: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'],
});

export const getChartColors = (isDarkSurface: boolean, paper = false): ChartColors =>
  paper ? getPaperChartColors(isDarkSurface) : getClassicChartColors(isDarkSurface);

/**
 * Hook to get theme-aware chart colors: quiet paper outside winter.
 */
export const useChartColors = (): ChartColors => {
  const isDarkSurface = useIsDarkSurface();
  const { isWinterTheme } = useSeasonalThemeBase();
  return getChartColors(isDarkSurface, !isWinterTheme);
};
