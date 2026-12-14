import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import LeagueHistoryBar from '../LeagueHistoryBar';

const renderBar = () =>
  render(
    <MemoryRouter>
      <LeagueHistoryBar />
    </MemoryRouter>
  );

describe('LeagueHistoryBar', () => {
  it('links to the history page in the paper look', () => {
    renderBar();
    const link = screen.getByRole('link', { name: /league history/i });
    expect(link).toHaveAttribute('href', '/history');
    expect(link.className).toContain('paper-mono');
    expect(link.className).not.toContain('rounded-lg');
  });
});
