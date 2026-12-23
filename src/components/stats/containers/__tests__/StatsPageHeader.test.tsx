import { render as renderPlain, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

let mockIsMobile = false;
vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => mockIsMobile,
}));

vi.mock('@/hooks/usePowerScoreWeights', () => ({
  usePowerScoreWeights: () => ({ win: 40, sos: 45, game: 15 }),
}));

vi.mock('@/components/ui/season-badge', () => ({
  default: () => <div data-testid="season-badge" />,
}));

import StatsPageHeader from '../StatsPageHeader';

const render = (ui: React.ReactElement) => renderPlain(ui, { wrapper: MemoryRouter });

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('StatsPageHeader', () => {
  beforeAll(() => {
    // jsdom has no pointer capture, which Radix's popover reaches for.
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
  });

  beforeEach(() => {
    mockIsMobile = false;
  });

  it('shows the Standings title and season badge on desktop', () => {
    render(<StatsPageHeader />);
    expect(screen.getByText('Standings')).toBeInTheDocument();
    expect(
      screen.queryByText('Current season rankings and performance metrics')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('season-badge')).toBeInTheDocument();
  });

  // The phone used to hide it and show "Current Standings" on the card instead.
  it('shows the title on a phone too', () => {
    mockIsMobile = true;
    render(<StatsPageHeader />);
    expect(screen.getByRole('heading', { level: 1, name: 'Standings' })).not.toHaveClass('sr-only');
    expect(screen.getByTestId('season-badge')).toBeInTheDocument();
  });

  it('links to Insights on a desktop only; a phone has the link under the rows', () => {
    const desktop = render(<StatsPageHeader />);
    expect(screen.getByRole('link', { name: 'Insights' })).toHaveAttribute('href', '/insights');
    desktop.unmount();

    mockIsMobile = true;
    render(<StatsPageHeader />);
    expect(screen.queryByRole('link', { name: 'Insights' })).not.toBeInTheDocument();
  });

  it('offers "More stats" only when the page says there is somewhere to go', async () => {
    const onShowMore = vi.fn();
    const { rerender } = render(<StatsPageHeader />);
    expect(screen.queryByRole('button', { name: 'More stats' })).not.toBeInTheDocument();

    rerender(<StatsPageHeader onShowMore={onShowMore} />);
    await userEvent.click(screen.getByRole('button', { name: 'More stats' }));
    expect(onShowMore).toHaveBeenCalledTimes(1);
  });

  it('explains the ranking and the Power Score, with the live weights and a colour legend', async () => {
    render(<StatsPageHeader />);

    await userEvent.click(screen.getByRole('button', { name: 'What is Power Score?' }));

    expect(screen.getByText(/ranked by Power Score, not by wins/)).toBeInTheDocument();
    expect(screen.getByText(/40% match win rate/)).toBeInTheDocument();
    expect(screen.getByText(/45% strength of schedule/)).toBeInTheDocument();
    expect(screen.getByText('85 and above')).toBeInTheDocument();
    expect(screen.getByText('Elite Performance')).toBeInTheDocument();
    expect(screen.getByText('under 20')).toBeInTheDocument();
  });

  it('says a failed refresh left the last loaded standings on screen', () => {
    render(
      <StatsPageHeader
        updatedAt={new Date(2026, 9, 8, 21, 5).getTime()}
        onRefresh={vi.fn()}
        refreshFailed
      />
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Could not refresh. Showing the last loaded data (9:05 PM).'
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  // On a narrow phone the line takes a row of its own, so its space is held.
  it('holds the place of the Updated line while the first load is under way', () => {
    const { rerender } = render(<StatsPageHeader onRefresh={vi.fn()} loading />);
    expect(screen.getByTestId('updated-space')).toBeInTheDocument();

    rerender(<StatsPageHeader onRefresh={vi.fn()} updatedAt={Date.now()} />);
    expect(screen.queryByTestId('updated-space')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/^Updated/);
  });

  it('gives the phone h1 to the page, focusable but out of the Tab order', () => {
    mockIsMobile = true;
    const headingRef = React.createRef<HTMLHeadingElement>();
    render(<StatsPageHeader headingRef={headingRef} />);
    expect(headingRef.current).toBe(screen.getByRole('heading', { level: 1, name: 'Standings' }));
    expect(headingRef.current).toHaveAttribute('tabindex', '-1');
  });
});
