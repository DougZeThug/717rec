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
  it('draws on a white ground for a light page', () => {
    const colors = getChartColors(false);
    expect(colors.background).toBe('#ffffff');
    expect(colors.gridColor).toBe('#e5e7eb');
    expect(colors.textColor).toBe('#334155');
  });

  it('draws on a dark ground for a dark page', () => {
    const colors = getChartColors(true);
    expect(colors.background).toBe('#1f2937');
    expect(colors.gridColor).toBe('#374151');
    expect(colors.textColor).toBe('#e5e7eb');
  });

  it('keeps the win, loss and power-score bar colours on both grounds', () => {
    // These read the same against either ground and must not drift apart.
    expect(getChartColors(true).winLoss.win).toBe(getChartColors(false).winLoss.win);
    expect(getChartColors(true).winLoss.loss).toBe(getChartColors(false).winLoss.loss);
    expect(getChartColors(true).powerScore.bar).toBe(getChartColors(false).powerScore.bar);
  });

  it('prints in ink, navy and orange on quiet paper', () => {
    const light = getChartColors(false, true);
    expect(light.background).toBe('#f4f1ea');
    expect(light.textColor).toBe('#16182f');
    expect(light.powerScore.bar).toBe('#232682');
    expect(light.powerScore.highlight).toBe('#d95f00');
    expect(light.series.slice(0, 3)).toEqual(['#232682', '#e56d12', '#16182f']);

    const dark = getChartColors(true, true);
    expect(dark.background).toBe('#1b1e38');
    expect(dark.textColor).toBe('#f4f1ea');
    expect(dark.powerScore.bar).toBe('#8a8eeb');
  });

  it('prints wins in navy and losses in orange on quiet paper', () => {
    // No stray green on paper. The tooltip names each bar.
    expect(getChartColors(false, true).winLoss).toMatchObject({ win: '#232682', loss: '#d95f00' });
    expect(getChartColors(true, true).winLoss).toMatchObject({ win: '#8a8eeb', loss: '#e56d12' });
  });

  it('keeps green and red wins and losses in winter', () => {
    expect(getChartColors(false).winLoss).toMatchObject({ win: '#10b981', loss: '#ef4444' });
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

  it('uses the dark colours for the winter theme, which is also a dark page', () => {
    // The bug this replaces: `resolvedTheme === 'dark'` is false under
    // `winter-frozen`, so every chart drew a white ground on a dark page.
    withTheme('winter-frozen');
    const { result } = renderHook(() => useChartColors());
    expect(result.current.background).toBe('#1f2937');
    // Winter is not paper: it keeps the classic violet bars.
    expect(result.current.powerScore.bar).toBe('#a288f5');
    // And green and red wins and losses.
    expect(result.current.winLoss).toMatchObject({ win: '#10b981', loss: '#ef4444' });
  });
});
