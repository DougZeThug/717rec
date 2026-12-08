import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import type { Team } from '@/types';

import TeamCardCompact from '../TeamCardCompact';

const team = { id: 't1', name: 'Degeneration X' } as Team;

const renderBadge = (isWinter: boolean) => {
  render(
    <MemoryRouter>
      <TeamCardCompact team={team} rank={1} isWinter={isWinter} />
    </MemoryRouter>
  );
  return screen.getByText('#1');
};

// The rank badge is 12px bold text, so WCAG AA wants 4.5:1. The normal themes
// use the primary fill with its own foreground (about 4.9:1 light, 5.4:1 dark).
// Winter uses white on cyan-700 (5.36:1); cyan-500 is 2.43:1. A failing colour
// was live until e2e/a11y.spec.ts caught it, and it only catches it on the runs
// where it happens to scan a team card, so these assertions are the
// deterministic guard.
describe('TeamCardCompact rank badge contrast', () => {
  it('uses the primary fill with its foreground in the normal themes', () => {
    const badge = renderBadge(false);

    expect(badge).toHaveClass('bg-primary', 'text-primary-foreground');
    // White on the dark-mode primary would fail; the foreground token is dark there.
    expect(badge).not.toHaveClass('text-white');
    expect(badge.className).not.toMatch(/bg-blue-/);
  });

  it('uses cyan-700 in the winter theme, never the cyan-500 that fails AA', () => {
    const badge = renderBadge(true);

    expect(badge).toHaveClass('bg-cyan-700', 'text-white');
    // 2.43:1 — the worst of the two, and it applied in both light and dark.
    expect(badge.className).not.toContain('bg-cyan-500');
  });
});

// A long team name used to be cut to one line ("FAKE TEAM BRAVO WI…"). It now
// wraps to two, and the card fills its carousel slot so cards stay one height.
describe('TeamCardCompact team name', () => {
  it('wraps to two lines instead of truncating', () => {
    render(
      <MemoryRouter>
        <TeamCardCompact team={team} rank={1} />
      </MemoryRouter>
    );

    const name = screen.getByRole('heading', { name: 'Degeneration X' });

    expect(name).toHaveClass('line-clamp-2', 'break-words');
    expect(name).not.toHaveClass('truncate');
    expect(screen.getByRole('link')).toHaveClass('h-full');
  });
});
