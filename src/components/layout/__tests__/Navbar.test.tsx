import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import Navbar from '@/components/layout/Navbar';

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  motion: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement> & { layout?: boolean }) => {
      const { layout: _layout, ...rest } = props;
      return <div {...rest}>{children}</div>;
    },
  },
  m: {
    div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement> & { layout?: boolean }) => {
      const { layout: _layout, ...rest } = props;
      return <div {...rest}>{children}</div>;
    },
  },
}));

const adminAccessMock = vi.fn(() => ({ isAdminAccessGranted: false, isLoading: false }));

vi.mock('@/hooks/useAdminAccess', () => ({
  useAdminAccess: () => adminAccessMock(),
}));

const isMobileMock = vi.fn(() => false);

const prefetchRouteMock = vi.fn();

vi.mock('@/utils/routePrefetch', () => ({
  prefetchRoute: (path: string) => prefetchRouteMock(path),
}));

vi.mock('@/hooks/useMobile', () => ({
  useIsMobile: () => isMobileMock(),
}));

const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalThemeBase: () => theme,
}));

vi.mock('@/components/navigation/CommandPalette', () => ({
  default: () => <div data-testid="command-palette" />,
}));

vi.mock('@/components/layout/navbar/NavActions', () => ({
  default: ({ size }: { size?: string }) => (
    <div data-testid="nav-actions">actions-{size ?? 'default'}</div>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  adminAccessMock.mockReturnValue({ isAdminAccessGranted: false, isLoading: false });
  isMobileMock.mockReturnValue(false);
  theme.isWinterTheme = false;
});

describe('Navbar', () => {
  it('prints the paper poster header outside the winter theme', () => {
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: 'Primary' });
    expect(nav).toHaveClass('paper-nav');
    expect(nav).not.toHaveClass('navbar-winter');
  });

  it('keeps the ice-glass header in the winter theme', () => {
    theme.isWinterTheme = true;
    render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: 'Primary' });
    expect(nav).toHaveClass('navbar-winter', 'text-white');
    expect(nav).not.toHaveClass('paper-nav');
  });

  it('renders route links and toggles mobile menu open/close', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Teams' })).toHaveAttribute('href', '/teams');

    const toggle = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Close menu' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Help' }).at(-1)).toHaveAttribute('href', '/help');

    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
  });

  it('hides Admin from everyone who is not an admin', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  });

  it('puts Admin in the header for an admin, on desktop and in the phone menu', () => {
    // X-03: the only link to /admin used to be inside the user menu.
    adminAccessMock.mockReturnValue({ isAdminAccessGranted: true, isLoading: false });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');

    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    expect(screen.getAllByRole('link', { name: 'Admin' }).at(-1)).toHaveAttribute('href', '/admin');
  });

  it('holds Admin back until the profile has loaded, so it does not appear late', () => {
    adminAccessMock.mockReturnValue({ isAdminAccessGranted: true, isLoading: true });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  });

  it('prefetches a route on hover, focus and touch, not only on click', () => {
    // Three separate handlers; a link reached by keyboard or by thumb should
    // start the same chunk load a mouse does.
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    const teams = screen.getByRole('link', { name: 'Teams' });

    fireEvent.mouseEnter(teams);
    fireEvent.focus(teams);
    fireEvent.touchStart(teams);

    expect(prefetchRouteMock).toHaveBeenCalledTimes(3);
    expect(prefetchRouteMock).toHaveBeenCalledWith('/teams');
  });

  it('carries the command palette that the deleted pill bar used to host', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.getByTestId('command-palette')).toBeInTheDocument();
  });

  it('leaves the palette unmounted on a phone, where Cmd+K cannot be pressed', () => {
    isMobileMock.mockReturnValue(true);
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    expect(screen.queryByTestId('command-palette')).toBeNull();
  });

  // The open phone menu grows the row, and items-center used to carry the brand
  // down to the middle of it. self-start keeps it at the top; shrink-0 stops a
  // narrow phone squeezing it under the Sign in button, and a desktop squeezing
  // it to 61px so that the wordmark ran under the Home pill (it was lg:shrink).
  it('keeps the brand at the top of the row and unsqueezed at every width', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Navbar />
      </MemoryRouter>
    );

    const brandBox = screen.getByRole('link', { name: /717Rec League Logo/i }).parentElement;

    expect(brandBox).toHaveClass('self-start', 'shrink-0');
    expect(brandBox).not.toHaveClass('lg:shrink');
  });

  it('matches snapshot in closed state', () => {
    const { asFragment } = render(
      <MemoryRouter>
        <Navbar />
      </MemoryRouter>
    );

    expect(asFragment()).toMatchSnapshot();
  });
});
