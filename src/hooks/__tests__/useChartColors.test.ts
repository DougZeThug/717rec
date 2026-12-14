import { renderHook } from '@testing-library/react';
import { useTheme } from 'next-themes';
import { describe, expect, it, vi } from 'vitest';

import { getChartColors, useChartColors } from '../useChartColors';

vi.mock('next-themes', () => ({ useTheme: vi.fn() }));

const mockedUseTheme = vi.mocked(useTheme);

/** Minimal next-themes shape: both fields carry the theme name. */
const withTheme = (theme: string) =>
  mockedUseTheme.mockReturnValue({ theme, resolvedTheme: theme } as unknown as ReturnType<
    typeof useTheme
  >);

describe('getChartColors', () => {
  it('prints in ink, navy and orange on quiet paper', () => {
    const light = getChartColors(false);
    expect(light.background).toBe('#f4f1ea');
    expect(light.textColor).toBe('#16182f');
    expect(light.powerScore.bar).toBe('#232682');
    expect(light.powerScore.highlight).toBe('#d95f00');
    expect(light.series.slice(0, 3)).toEqual(['#232682', '#e56d12', '#16182f']);

    const dark = getChartColors(true);
    expect(dark.background).toBe('#1b1e38');
    expect(dark.textColor).toBe('#f4f1ea');
    expect(dark.powerScore.bar).toBe('#8a8eeb');
  });

  it('prints wins in navy and losses in orange on quiet paper', () => {
    // No stray green on paper. The tooltip names each bar.
    expect(getChartColors(false).winLoss).toMatchObject({ win: '#232682', loss: '#d95f00' });
    expect(getChartColors(true).winLoss).toMatchObject({ win: '#8a8eeb', loss: '#e56d12' });
  });
});

describe('useChartColors', () => {
  it('uses the light paper colours for the light theme', () => {
    withTheme('light');
    expect(renderHook(() => useChartColors()).result.current.background).toBe('#f4f1ea');
  });

  it('uses the dark paper colours for the dark theme', () => {
    withTheme('dark');
    expect(renderHook(() => useChartColors()).result.current.background).toBe('#1b1e38');
  });
});
