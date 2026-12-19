import { describe, expect, it } from 'vitest';

import { getSosColor, getSweepRateColor } from '../colors';

describe('src/utils/colors/index.ts', () => {
  it.each([
    { label: 'null value', input: null, expected: 'text-muted-foreground' },
    { label: 'undefined value', input: undefined, expected: 'text-muted-foreground' },
    { label: 'very hard boundary', input: 0.875, expected: 'text-red-800 dark:text-red-400' },
    { label: 'hard boundary', input: 0.75, expected: 'text-red-700 dark:text-red-300' },
    { label: 'moderate boundary', input: 0.55, expected: 'text-orange-800 dark:text-orange-400' },
    { label: 'easy bucket', input: 0.54, expected: 'text-green-800 dark:text-green-500' },
  ])('getSosColor: $label', ({ input, expected }) => {
    expect(getSosColor(input)).toBe(expected);
  });

  it.each([
    { label: 'null value', input: null, expected: 'text-muted-foreground' },
    { label: 'undefined value', input: undefined, expected: 'text-muted-foreground' },
    { label: 'elite boundary', input: 70, expected: 'text-yellow-800 dark:text-yellow-500' },
    { label: 'excellent boundary', input: 55, expected: 'text-green-800 dark:text-green-500' },
    { label: 'good boundary', input: 40, expected: 'text-blue-700 dark:text-blue-400' },
    { label: 'average boundary', input: 25, expected: 'text-orange-800 dark:text-orange-400' },
    { label: 'below average fallback', input: 24, expected: 'text-red-700 dark:text-red-400' },
  ])('getSweepRateColor: $label', ({ input, expected }) => {
    expect(getSweepRateColor(input)).toBe(expected);
  });
});
