import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import RankTrendIndicator from '../RankTrendIndicator';

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('RankTrendIndicator', () => {
  it('shows a dash when rankChange is undefined', () => {
    render(<RankTrendIndicator />);
    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('shows "0" when the rank did not change', () => {
    render(<RankTrendIndicator rankChange={0} />);
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(screen.queryByText('+0')).not.toBeInTheDocument();
  });

  it('shows a green upward trend with +N when the team moved up', () => {
    const { container } = render(<RankTrendIndicator rankChange={3} />);
    expect(screen.getByText('+3')).toBeInTheDocument();
    // The theme green (--success) reads on the paper, dark and winter grounds.
    expect(container.querySelector('.text-success')).toBeInTheDocument();
    expect(container.querySelector('.text-destructive-text')).not.toBeInTheDocument();
  });

  it('shows a red downward trend with the negative value when the team moved down', () => {
    const { container } = render(<RankTrendIndicator rankChange={-2} />);
    expect(screen.getByText('-2')).toBeInTheDocument();
    expect(container.querySelector('.text-destructive-text')).toBeInTheDocument();
    expect(container.querySelector('.text-success')).not.toBeInTheDocument();
  });

  // Every moved team used to pulse with a round green or red burst on each load
  // and each refetch. The arrow, the number and the colour stay; the flash is gone.
  it.each([3, -2])('draws %i with no flash, on load or after a refetch', (rankChange) => {
    const { container, rerender } = render(<RankTrendIndicator rankChange={rankChange} />);
    const indicator = container.firstElementChild as HTMLElement;

    expect(indicator.children).toHaveLength(2);
    expect(indicator.querySelector('svg')).toBeInTheDocument();
    expect(container.querySelector('.animate-pulse, .rounded-full')).not.toBeInTheDocument();
    expect(indicator).not.toHaveAttribute('style');

    rerender(<RankTrendIndicator rankChange={rankChange * 2} />);
    expect(container.querySelector('.animate-pulse, .rounded-full')).not.toBeInTheDocument();
    expect(container.firstElementChild?.children).toHaveLength(2);
  });
});
