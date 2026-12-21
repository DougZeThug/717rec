import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Mocks ───────────────────────────────────────────────────────────────────

let mockIsMobile = false;
vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => mockIsMobile,
}));

const mockNavigate = vi.fn();
vi.mock('react-router', () => ({
  useNavigate: () => mockNavigate,
}));

vi.mock('@/components/ui/season-badge', () => ({
  default: () => <div data-testid="season-badge" />,
}));

vi.mock('@/components/layout/PageHeader', () => ({
  default: ({ title, description }: { title: string; description?: string }) => (
    <div data-testid="page-header">
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
  ),
}));

import StatsPageHeader from '../StatsPageHeader';

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('StatsPageHeader', () => {
  beforeEach(() => {
    mockIsMobile = false;
    mockNavigate.mockReset();
  });

  it('shows the Standings title and season badge on desktop', () => {
    render(<StatsPageHeader />);
    expect(screen.getByText('Standings')).toBeInTheDocument();
    expect(
      screen.queryByText('Current season rankings and performance metrics')
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('season-badge')).toBeInTheDocument();
  });

  it('hides the big page header on mobile', () => {
    mockIsMobile = true;
    render(<StatsPageHeader />);
    expect(screen.queryByTestId('page-header')).not.toBeInTheDocument();
    expect(screen.getByTestId('season-badge')).toBeInTheDocument();
  });

  it('navigates to /insights when the Insights button is clicked (desktop)', async () => {
    render(<StatsPageHeader />);
    await userEvent.click(screen.getByRole('button', { name: /insights/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/insights');
  });

  it('navigates to /insights when the Insights button is clicked (mobile)', async () => {
    mockIsMobile = true;
    render(<StatsPageHeader />);
    await userEvent.click(screen.getByRole('button', { name: /insights/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/insights');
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

  // The rows below must not move down when the "Updated" line arrives with them.
  it('holds the Updated line’s place while the first load is under way', () => {
    const { container, rerender } = render(<StatsPageHeader onRefresh={vi.fn()} loading />);
    expect(container.querySelector('.h-11[aria-hidden="true"]')).not.toBeNull();

    rerender(<StatsPageHeader onRefresh={vi.fn()} updatedAt={Date.now()} />);
    expect(container.querySelector('.h-11[aria-hidden="true"]')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/^Updated/);
  });

  it('gives the phone h1 to the page, focusable but out of the Tab order', () => {
    mockIsMobile = true;
    const headingRef = React.createRef<HTMLHeadingElement>();
    render(<StatsPageHeader headingRef={headingRef} />);
    expect(headingRef.current).toBe(screen.getByRole('heading', { level: 1, name: 'Standings' }));
    expect(headingRef.current).toHaveAttribute('tabindex', '-1');
  });

  it('shows exactly one Insights button per layout', () => {
    render(<StatsPageHeader />);
    expect(screen.getAllByRole('button', { name: /insights/i })).toHaveLength(1);
  });
});
