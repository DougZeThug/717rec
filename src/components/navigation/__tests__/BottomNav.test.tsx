import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AppNavigation from '@/components/navigation/AppNavigation';
import BottomNav from '@/components/navigation/BottomNav';
import { clearUnsavedWork, registerUnsavedWork } from '@/utils/unsavedChanges';

const isMobileMock = vi.fn(() => true);

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => isMobileMock(),
}));

// The real module is `@/hooks/useSeasonalTheme`; the suite this file replaces
// mocked a path that does not exist, so the hook ran for real and the mock was
// doing nothing.
const theme = vi.hoisted(() => ({ isWinterTheme: false }));
vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalThemeBase: () => ({ isWinterTheme: theme.isWinterTheme }),
}));

const LocationProbe = () => <div data-testid="location">{useLocation().pathname}</div>;

const renderAt = (path: string, node: React.ReactNode) =>
  render(<MemoryRouter initialEntries={[path]}>{node}</MemoryRouter>);

describe('BottomNav', () => {
  it('offers its four tabs on a phone', () => {
    isMobileMock.mockReturnValue(true);
    renderAt('/playoffs', <BottomNav />);

    expect(screen.getByRole('link', { name: /Standings/i })).toHaveAttribute('href', '/stats');
    expect(screen.getByRole('link', { name: /Schedule/i })).toHaveAttribute('href', '/schedule');
    expect(screen.getByRole('link', { name: /Teams/i })).toHaveAttribute('href', '/teams');
    expect(screen.getByRole('link', { name: /Playoffs/i })).toHaveAttribute('href', '/playoffs');
  });

  it('names itself so it is a landmark, not an anonymous strip', () => {
    isMobileMock.mockReturnValue(true);
    renderAt('/', <BottomNav />);

    expect(screen.getByRole('navigation', { name: 'Main sections' })).toBeInTheDocument();
  });

  it('keeps a tab lit on a page inside it, not only on the tab page itself', () => {
    isMobileMock.mockReturnValue(true);
    renderAt('/teams/3-amigos', <BottomNav />);

    expect(screen.getByRole('link', { name: /Teams/i })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Schedule/i })).not.toHaveAttribute('aria-current');
  });

  it('uses stamped icons in the paper look', () => {
    isMobileMock.mockReturnValue(true);
    theme.isWinterTheme = false;
    const { container } = renderAt('/schedule', <BottomNav />);

    const nav = screen.getByRole('navigation', { name: 'Main sections' });
    expect(nav).toHaveClass('paper-stamp-tabs');
    expect(container.querySelectorAll('.paper-stamp-box')).toHaveLength(4);
    // The selected tab is the one the orange stamp CSS keys on.
    expect(screen.getByRole('link', { name: /Schedule/i })).toHaveAttribute('aria-current', 'page');
  });

  it('keeps the Lucide icons and no stamps in the winter theme', () => {
    isMobileMock.mockReturnValue(true);
    theme.isWinterTheme = true;
    try {
      const { container } = renderAt('/schedule', <BottomNav />);

      const nav = screen.getByRole('navigation', { name: 'Main sections' });
      expect(nav).toHaveClass('bottom-nav-winter');
      expect(nav).not.toHaveClass('paper-stamp-tabs');
      expect(container.querySelector('.paper-stamp-box')).toBeNull();
      expect(container.querySelector('filter')).toBeNull();
      expect(container.querySelectorAll('svg.lucide')).toHaveLength(4);
    } finally {
      theme.isWinterTheme = false;
    }
  });

  it('renders nothing above the phone breakpoint', () => {
    isMobileMock.mockReturnValue(false);
    const { container } = renderAt('/teams', <BottomNav />);

    expect(container).toBeEmptyDOMElement();
  });
});

describe('AppNavigation', () => {
  it('is the tab bar and nothing else — the desktop pill bar is gone', () => {
    // X-02: a second nav row used to render here, below <main>, duplicating
    // three of the header's links.
    // On a desktop only the hidden stamp filter renders: no links, no nav.
    isMobileMock.mockReturnValue(false);
    const { container } = renderAt('/teams', <AppNavigation />);

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(container.children).toHaveLength(1);
    expect(container.querySelector('svg[aria-hidden] filter#paper-stamp-rough')).not.toBeNull();
  });

  it('still carries the tab bar on a phone', () => {
    isMobileMock.mockReturnValue(true);
    renderAt('/stats', <AppNavigation />);

    expect(screen.getByRole('navigation', { name: 'Main sections' })).toBeInTheDocument();
  });
});

/**
 * This bar is pinned to the bottom of every screen on a phone, the admin
 * console included — which is exactly where scores get typed. One stray tap
 * used to take the lot with no warning.
 */
describe('BottomNav with unsaved work on screen', () => {
  let confirmSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    isMobileMock.mockReturnValue(true);
    clearUnsavedWork();
    confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    registerUnsavedWork({ isDirty: () => true, message: 'Unsaved scores' });
  });

  afterEach(() => {
    confirmSpy.mockRestore();
    clearUnsavedWork();
  });

  const renderWithProbe = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <BottomNav />
        <LocationProbe />
      </MemoryRouter>
    );

  it('asks before a tab throws it away', async () => {
    renderWithProbe('/admin/scores');

    await userEvent.click(screen.getByRole('link', { name: /Schedule/i }));

    expect(confirmSpy).toHaveBeenCalledWith('Unsaved scores');
    expect(screen.getByTestId('location')).toHaveTextContent('/schedule');
  });

  it('stays put when the admin says no', async () => {
    confirmSpy.mockReturnValue(false);
    renderWithProbe('/admin/scores');

    await userEvent.click(screen.getByRole('link', { name: /Schedule/i }));

    expect(screen.getByTestId('location')).toHaveTextContent('/admin/scores');
  });

  it('never asks while there is nothing to lose', async () => {
    clearUnsavedWork();
    renderWithProbe('/admin/scores');

    await userEvent.click(screen.getByRole('link', { name: /Teams/i }));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent('/teams');
  });
});
