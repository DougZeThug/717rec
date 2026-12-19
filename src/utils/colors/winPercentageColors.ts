import { winPercentageThresholds } from './thresholds';

/**
 * Get color classes for win percentage display. Each shade reads at 4.5:1 or
 * more on the paper and on a paper card, in both themes (paperContrast.test.ts).
 */
export const getWinPercentageColor = (percentage: number): string => {
  if (percentage >= winPercentageThresholds.excellent) {
    return 'text-green-800 dark:text-green-500';
  }
  if (percentage >= winPercentageThresholds.good) {
    return 'text-blue-700 dark:text-blue-400';
  }
  if (percentage >= winPercentageThresholds.average) {
    return 'text-orange-800 dark:text-orange-400';
  }
  return 'text-red-700 dark:text-red-400';
};
