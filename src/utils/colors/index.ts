// Utility functions for color-coding various stats

// Re-export power score utilities from centralized location
export {
  formatPowerScore,
  getPowerScoreColor,
  getPowerScoreDescription,
} from '@/utils/colors/powerScoreColors';

// Re-export division badge color from centralized location
export { getDivisionBadgeColor } from '@/utils/colors/divisionColors';

// FIXED: Corrected SOS color mapping - higher SOS (harder schedule) = red, lower SOS (easier schedule) = green
export const getSosColor = (sos: number | null | undefined): string => {
  if (sos === null || sos === undefined) {
    return 'text-muted-foreground';
  }

  // Higher SOS means tougher schedule (red), lower means easier (green).
  // Shades read at 4.5:1 or more on paper in both themes (paperContrast.test.ts).
  // In dark mode "very hard" stays one shade deeper than "hard".
  if (sos >= 0.875) return 'text-red-800 dark:text-red-400'; // Very hard schedule
  if (sos >= 0.75) return 'text-red-700 dark:text-red-300'; // Hard schedule
  if (sos >= 0.55) return 'text-orange-800 dark:text-orange-400'; // Moderate schedule
  return 'text-green-800 dark:text-green-500'; // Easy schedule
};

// Sweep rate color mapping - higher sweep rate (more dominant) = better colors
export const getSweepRateColor = (rate: number | null | undefined): string => {
  if (rate === null || rate === undefined) {
    return 'text-muted-foreground';
  }

  // Same shades as the Power Score bands of the same hue, so they read at
  // 4.5:1 or more on paper in both themes (paperContrast.test.ts).

  // Elite dominance - Gold
  if (rate >= 70) return 'text-yellow-800 dark:text-yellow-500';

  // Excellent - Green
  if (rate >= 55) return 'text-green-800 dark:text-green-500';

  // Good - Blue
  if (rate >= 40) return 'text-blue-700 dark:text-blue-400';

  // Average - Orange
  if (rate >= 25) return 'text-orange-800 dark:text-orange-400';

  // Below average - Red
  return 'text-red-700 dark:text-red-400';
};
