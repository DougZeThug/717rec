import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  hook: {
    matches: [] as { id: string }[],
    isLoading: false,
    failedToLoad: false,
    refetch: vi.fn(),
  },
}));

vi.mock('@/hooks/usePendingScoresMatches', () => ({
  usePendingScoresMatches: () => mocks.hook,
}));
// The card itself is covered by its own tests.
vi.mock('@/components/home/PendingScoresCard', () => ({
  default: () => <div data-testid="pending-scores-card" />,
}));

import { PendingScoresSection } from '../IndexSections';

describe('PendingScoresSection', () => {
  beforeEach(() => {
    mocks.hook = { matches: [], isLoading: false, failedToLoad: false, refetch: vi.fn() };
  });

  it('shows the card when there are matches waiting for a score', () => {
    mocks.hook.matches = [{ id: 'm1' }];
    render(<PendingScoresSection />);
    expect(screen.getByTestId('pending-scores-card')).toBeInTheDocument();
  });

  it('draws nothing when no match is waiting', () => {
    const { container } = render(<PendingScoresSection />);
    expect(container).toBeEmptyDOMElement();
  });

  // It used to hide on a failed load too, so a dropped connection looked like
  // a week with nothing to report.
  it('says the section could not load, and Try again reads again', async () => {
    mocks.hook.failedToLoad = true;
    render(<PendingScoresSection />);

    expect(screen.getByRole('alert')).toHaveTextContent('Pending scores could not load');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(mocks.hook.refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('pending-scores-card')).not.toBeInTheDocument();
  });
});
