import { render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import Help from '../Help';

vi.mock('@/components/seo/SeoHead', () => ({ default: () => null }));
vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => ({ isAdminAccessGranted: false }),
}));
vi.mock('@/hooks/usePowerScoreWeights', () => ({
  usePowerScoreWeights: () => ({ win: 40, sos: 45, game: 15 }),
}));

// The page used to open as a stack of closed bars with nothing to read.
it('opens the first help topic on arrival, and only that one', () => {
  render(
    <MemoryRouter>
      <Help />
    </MemoryRouter>
  );

  const open = screen
    .getAllByRole('button', { expanded: true })
    .map((trigger) => trigger.textContent);
  expect(open).toEqual(['Welcome to 717REC']);
});
