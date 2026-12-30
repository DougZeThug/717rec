import { render, screen } from '@testing-library/react';
import { CalendarDays } from 'lucide-react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';

import { EmptyState } from '../empty-state';

it('keeps the focus on a link whose label changes', () => {
  const page = (label: string) => (
    <MemoryRouter>
      <EmptyState
        icon={CalendarDays}
        title="No results"
        description="Look in History."
        actions={[{ label, href: '/history?night=2026-10-15' }]}
      />
    </MemoryRouter>
  );
  const { rerender } = render(page('View Fall 2026 recap'));
  screen.getByRole('link').focus();
  rerender(page('View October 15 results'));
  expect(screen.getByRole('link', { name: 'View October 15 results' })).toHaveFocus();
});
