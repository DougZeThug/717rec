import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return { ...actual, useNavigate: () => mockNavigate };
});

const mockUseAuth = vi.fn();
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => mockUseAuth() }));
const mockUseAdminAccess = vi.fn();
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => mockUseAdminAccess() }));
const mockWinter = vi.fn(() => false);
vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalThemeBase: () => ({ isWinterTheme: mockWinter() }),
}));
const mockToast = vi.fn();
vi.mock('@/hooks/useToast', () => ({ toast: (...args: unknown[]) => mockToast(...args) }));

vi.mock('@/components/admin/dashboard/AdminSidebar', () => ({
  default: ({ section }: { section: string }) => (
    <div data-testid="admin-sidebar">Admin Sidebar: {section}</div>
  ),
}));
vi.mock('@/components/admin/AdminAccessModal', () => ({
  AdminAccessModal: ({
    isOpen,
    onRequestAccess,
  }: {
    isOpen: boolean;
    onRequestAccess: () => void;
  }) =>
    isOpen ? (
      <div data-testid="admin-access-modal">
        <button onClick={onRequestAccess}>Request Access</button>
      </div>
    ) : null,
}));
vi.mock('framer-motion', () => ({
  motion: {
    div: ({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...rest}>{children}</div>
    ),
  },
  m: {
    div: ({ children, ...rest }: React.HTMLAttributes<HTMLDivElement>) => (
      <div {...rest}>{children}</div>
    ),
  },
}));

import React from 'react';

import { ADMIN_TAB_STORAGE_KEY, switchAdminTab } from '@/utils/adminTabs';

import AdminDashboard from '../AdminDashboard';

const LocationProbe = () => <div data-testid="location">{useLocation().pathname}</div>;

/**
 * The page is reached at two addresses: a bare `/admin`, which reopens the last
 * section, and `/admin/<section>`, which names one. Both go through the router
 * here so the redirects are real rather than mocked.
 */
const renderDashboard = (path = '/admin/timeslots') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <LocationProbe />
      <Routes>
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/admin/:section" element={<AdminDashboard />} />
      </Routes>
    </MemoryRouter>
  );

const currentPath = () => screen.getByTestId('location').textContent;

const asAdmin = () => {
  mockUseAuth.mockReturnValue({ user: { id: 'admin-1' }, authInitialized: true });
  mockUseAdminAccess.mockReturnValue({
    isAdminAccessGranted: true,
    requestAdminAccess: vi.fn(),
    isLoading: false,
  });
};

describe('AdminDashboard page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockWinter.mockReturnValue(false);
    sessionStorage.clear();
  });

  it('shows loading state while auth/admin checks are in progress', () => {
    mockUseAuth.mockReturnValue({ user: null, authInitialized: false });
    mockUseAdminAccess.mockReturnValue({
      isAdminAccessGranted: false,
      requestAdminAccess: vi.fn(),
      isLoading: true,
    });
    renderDashboard();
    expect(screen.getByText('Checking access...')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-access-modal')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users to /auth with return path state', () => {
    mockUseAuth.mockReturnValue({ user: null, authInitialized: true });
    mockUseAdminAccess.mockReturnValue({
      isAdminAccessGranted: false,
      requestAdminAccess: vi.fn(),
      isLoading: false,
    });
    renderDashboard('/admin/scores?week=3#row-9');
    // The section, its query and its anchor all come back after sign-in.
    expect(mockNavigate).toHaveBeenCalledWith('/auth', {
      state: { returnTo: '/admin/scores?week=3#row-9' },
    });
  });

  it('shows admin access request gate for authenticated non-admin users', () => {
    mockUseAuth.mockReturnValue({ user: { id: 'user-1' }, authInitialized: true });
    mockUseAdminAccess.mockReturnValue({
      isAdminAccessGranted: false,
      requestAdminAccess: vi.fn(),
      isLoading: false,
    });
    renderDashboard();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByTestId('admin-access-modal')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-sidebar')).not.toBeInTheDocument();
  });

  it('renders admin dashboard modules for authorized users', () => {
    asAdmin();
    renderDashboard();
    expect(screen.getByText('Admin Dashboard')).toBeInTheDocument();
    expect(screen.getByTestId('admin-sidebar')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-access-modal')).not.toBeInTheDocument();
  });

  it('opens the section named in the address', () => {
    asAdmin();
    renderDashboard('/admin/pending-matches');

    expect(screen.getByTestId('admin-sidebar')).toHaveTextContent('Admin Sidebar: pending-matches');
    expect(currentPath()).toBe('/admin/pending-matches');
  });

  // The user menu links to a bare /admin, so an admin mid-task who clicks it
  // should come back to what they were doing.
  it('sends a bare /admin to the section remembered from last time', () => {
    asAdmin();
    sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, 'divisions');
    renderDashboard('/admin');

    expect(currentPath()).toBe('/admin/divisions');
  });

  it('sends a bare /admin to Timeslots on a first visit', () => {
    asAdmin();
    renderDashboard('/admin');

    expect(currentPath()).toBe('/admin/timeslots');
  });

  // A typo, or a link from a build where the section was called something else.
  // It lands on the default rather than the remembered section, so a bad link
  // always ends up in the same predictable place.
  it('sends an address that names no section to Timeslots', () => {
    asAdmin();
    sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, 'divisions');
    renderDashboard('/admin/not-a-section');

    expect(currentPath()).toBe('/admin/timeslots');
  });

  it('remembers the section it opens, so a bare /admin comes back to it', () => {
    asAdmin();
    renderDashboard('/admin/divisions');

    expect(sessionStorage.getItem(ADMIN_TAB_STORAGE_KEY)).toBe('divisions');
  });

  // Codex review: switchAdminTab used to record the section before the shell
  // had a chance to refuse the switch, so cancelling over unsaved work still
  // left the refused section as the one a bare /admin reopened.
  it('does not remember a section that was only asked for', () => {
    asAdmin();
    sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, 'timeslots');
    renderDashboard('/admin/timeslots');

    switchAdminTab('blind-draw');

    expect(sessionStorage.getItem(ADMIN_TAB_STORAGE_KEY)).toBe('timeslots');
  });

  it('ignores a remembered section that no longer exists', () => {
    asAdmin();
    sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, 'section-from-an-older-build');
    renderDashboard('/admin');

    expect(currentPath()).toBe('/admin/timeslots');
  });

  // The remembered value is read back exactly as stored, so it can be anything
  // at all: blank, a real id with a query string stuck on, or a real id in the
  // wrong case. None of these names a section, so each one ends on the default
  // and never on a blank `/admin/` or on the section it resembles.
  it.each([
    ['an empty string', ''],
    ['an id with a query string stuck on', 'divisions?x=1'],
    ['an id in the wrong case', 'Divisions'],
  ])('sends a bare /admin to Timeslots when the remembered section is %s', (_label, stored) => {
    asAdmin();
    sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, stored);
    renderDashboard('/admin');

    expect(currentPath()).toBe('/admin/timeslots');
  });

  // Private mode, or a browser that blocks storage: nothing can be read back,
  // so a bare /admin still ends on the default instead of failing.
  it('sends a bare /admin to Timeslots when session storage cannot be read', () => {
    asAdmin();
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('private mode');
    });
    try {
      renderDashboard('/admin');

      expect(currentPath()).toBe('/admin/timeslots');
    } finally {
      getItem.mockRestore();
    }
  });

  it('calls requestAdminAccess after clicking request access', async () => {
    const requestAdminAccess = vi.fn();
    mockUseAuth.mockReturnValue({ user: { id: 'user-1' }, authInitialized: true });
    mockUseAdminAccess.mockReturnValue({
      isAdminAccessGranted: false,
      requestAdminAccess,
      isLoading: false,
    });
    renderDashboard();
    await userEvent.click(screen.getByRole('button', { name: 'Request Access' }));
    expect(requestAdminAccess).toHaveBeenCalled();
    // It must not claim an admin was told: there is no request feature yet.
    expect(mockToast).not.toHaveBeenCalled();
  });
  it('puts the dashboard on paper outside winter', () => {
    asAdmin();
    renderDashboard();
    // The same outer box that winter keeps plain.
    expect(screen.getByTestId('admin-sidebar').parentElement?.parentElement).toHaveClass(
      'paper-ground'
    );
    expect(screen.getByTestId('admin-sidebar').closest('.paper-ground')).toHaveClass(
      'paper-plain',
      'paper-admin'
    );
  });

  it('keeps the winter dashboard off paper', () => {
    asAdmin();
    mockWinter.mockReturnValue(true);
    renderDashboard();
    expect(screen.getByTestId('admin-sidebar').closest('.paper-ground')).toBeNull();
    // The outer box is still there (only its classes change), so a theme
    // switch does not remount the open section.
    const outer = screen.getByTestId('admin-sidebar').parentElement?.parentElement;
    expect(outer?.tagName).toBe('DIV');
    expect(outer).not.toHaveClass('paper-ground');
  });
});
