import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import LeagueHistoryBar from '../LeagueHistoryBar';

const theme = vi.hoisted(() => ({ shouldApplyWinter: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ shouldApplyWinter: theme.shouldApplyWinter }),
}));

const renderBar = () =>
  render(
    <MemoryRouter>
      <LeagueHistoryBar />
    </MemoryRouter>
  );

describe('LeagueHistoryBar', () => {
  beforeEach(() => {
    theme.shouldApplyWinter = false;
  });

  it('links to the history page in the paper look', () => {
    renderBar();
    const link = screen.getByRole('link', { name: /league history/i });
    expect(link).toHaveAttribute('href', '/history');
    expect(link.className).toContain('paper-mono');
    expect(link.className).not.toContain('rounded-lg');
  });

  it('keeps the rounded card in the winter theme', () => {
    theme.shouldApplyWinter = true;
    renderBar();
    const link = screen.getByRole('link', { name: /league history/i });
    expect(link).toHaveAttribute('href', '/history');
    expect(link.className).toContain('rounded-lg');
    expect(link.className).not.toContain('paper-mono');
  });
});
