import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseAuth = vi.hoisted(() => vi.fn());
const mockUseTeamMembership = vi.hoisted(() => vi.fn());
const mockUseAdminAccess = vi.hoisted(() => vi.fn());
const theme = vi.hoisted(() => ({ isWinterTheme: false }));

vi.mock('@/contexts/auth-context', () => ({ useAuth: () => mockUseAuth() }));
vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => mockUseTeamMembership(),
}));
vi.mock('@/hooks/useAdminAccess', () => ({ useAdminAccess: () => mockUseAdminAccess() }));
vi.mock('@/hooks/useSeasonalTheme', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useSeasonalTheme')>()),
  useSeasonalThemeBase: () => theme,
}));

import { clearUnsavedWork, registerUnsavedWork } from '@/utils/unsavedChanges';

import UserMenu from '../UserMenu';

const LocationProbe = () => <div data-testid="location">{useLocation().pathname}</div>;

const renderMenu = (initialPath = '/') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <UserMenu />
      <LocationProbe />
    </MemoryRouter>
  );

// Opened with the keyboard on purpose. A mouse click opens the menu and then
// Radix's own dismiss-on-outside-pointer handler closes it again in jsdom for
// every test after the first one in this file, so a click can only ever test
// the first case. Enter on the focused trigger is the same user action and is
// stable across tests.
const openMenu = async () => {
  const trigger = screen.getByRole('button', { name: /user menu/i });
  trigger.focus();
  await userEvent.keyboard('{Enter}');
};

/** Stable across renders, so a test can assert it was never reached. */
const mockSignOut = vi.fn();

describe('UserMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1' },
      profile: { username: 'doug' },
      signOut: mockSignOut,
    });
    mockUseAdminAccess.mockReturnValue({ isAdminAccessGranted: false });
    mockUseTeamMembership.mockReturnValue({ activeMembership: null });
    theme.isWinterTheme = false;
  });

  // A focused row is an ink bar on paper: Sign out turns cream there, as it
  // did through paper.css. Winter keeps the red on focus.
  it('lets the focused Sign out row turn cream on paper', async () => {
    renderMenu();
    await openMenu();

    const signOut = await screen.findByRole('menuitem', { name: /sign out/i });
    expect(signOut).toHaveClass('text-destructive-text', 'focus:text-paper-cream');
    expect(signOut).not.toHaveClass('focus:text-destructive-text');
  });

  it('keeps the red Sign out row on focus in winter', async () => {
    theme.isWinterTheme = true;
    renderMenu();
    await openMenu();

    const signOut = await screen.findByRole('menuitem', { name: /sign out/i });
    expect(signOut).toHaveClass('text-destructive-text', 'focus:text-destructive-text');
    expect(signOut).not.toHaveClass('focus:text-paper-cream');
  });

  // Radix keeps the open menu's guards on <body> until it closes. Leaving a
  // menu open makes the next test's first click land on that leftover state
  // instead of the trigger, so close it before cleanup runs.
  afterEach(async () => {
    if (document.querySelector('[role="menu"]')) {
      await userEvent.keyboard('{Escape}');
    }
  });

  // Below 380px only the icon shows, so Sign in no longer covers the wordmark.
  // The word is hidden with CSS, so the button needs its own name.
  it('keeps the name Sign in when the word is hidden on a narrow phone', () => {
    mockUseAuth.mockReturnValue({ user: null, profile: null, signOut: mockSignOut });
    renderMenu();

    const button = screen.getByRole('button', { name: 'Sign in' });

    expect(button).toHaveAttribute('aria-label', 'Sign in');
    expect(screen.getByText('Sign in')).toHaveClass('hidden!', 'min-[380px]:block!');
  });

  // Below 640px only the icon shows, so the name no longer crowds the header.
  // jsdom ignores CSS, so the test reads the classes. The button keeps its name.
  it('hides the username below 640px and keeps the button name', () => {
    renderMenu();

    const button = screen.getByRole('button', { name: 'User menu' });

    expect(button).toHaveAttribute('aria-label', 'User menu');
    expect(screen.getByText('doug')).toHaveClass('hidden', 'sm:inline');
  });

  // With only the icon showing, the button would be about 28px wide. It keeps a
  // 44px tap target below 640px, as the Sign in button does below 380px.
  it('keeps a 44px tap target on a phone while only the icon shows', () => {
    renderMenu();

    const button = screen.getByRole('button', { name: 'User menu' });

    expect(button).toHaveClass('min-w-11', 'sm:min-w-0');
    expect(button.querySelector('svg')).toHaveClass('mr-0', 'sm:mr-1');
  });

  it('sends an approved member to /my-team, where Leave Team lives', async () => {
    mockUseTeamMembership.mockReturnValue({
      activeMembership: { team_id: 'team-1', team: { name: 'Rail Riders' } },
    });
    renderMenu();
    await openMenu();

    // The team's public page has no Leave Team and no edit control, so a member
    // who is sent there cannot reach either.
    const link = await screen.findByRole('menuitem', { name: /my team/i });
    expect(link).toHaveAttribute('href', '/my-team');
  });

  it('offers Join a Team when there is no membership', async () => {
    renderMenu();
    await openMenu();

    expect(await screen.findByRole('menuitem', { name: /join a team/i })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /my team/i })).not.toBeInTheDocument();
  });

  // B-18: a refused join request keeps its row, so the raw membership is
  // truthy and carries the team that turned the person down. Linking them to
  // it as "My Team" would be worse than showing no team at all. The hook drops
  // a refusal from activeMembership, which is what this menu reads.
  it('does not offer a refused team as My Team', async () => {
    // Both fields are supplied, as the real hook supplies them: the raw row
    // still carries the team, activeMembership does not. Reading the wrong one
    // is the whole regression, so the raw row is deliberately truthy here.
    mockUseTeamMembership.mockReturnValue({
      membership: {
        team_id: 'team-1',
        team: { name: 'Rail Riders' },
        rejected_at: '2026-08-05T12:00:00.000Z',
      },
      activeMembership: null,
    });
    renderMenu();
    await openMenu();

    expect(screen.queryByRole('menuitem', { name: /my team/i })).not.toBeInTheDocument();
    expect(await screen.findByRole('menuitem', { name: /join a team/i })).toBeInTheDocument();
  });
  /**
   * A bare `/admin` reopens the remembered section. From inside the console
   * that is the section already on screen, and the redirect swaps the
   * dashboard's subtree for a `<Navigate>` on the way, unmounting the section
   * and losing whatever it held. Nothing asks first, because nothing navigates
   * through the shell's guard. See `isAdminConsolePath`.
   */
  describe('the Admin Panel link', () => {
    beforeEach(() => {
      mockUseAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
    });

    it('opens the console from outside it', async () => {
      renderMenu('/teams');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /admin panel/i }));

      expect(screen.getByTestId('location')).toHaveTextContent('/admin');
    });

    it('goes nowhere when the console is already open', async () => {
      renderMenu('/admin/scores');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /admin panel/i }));

      expect(screen.getByTestId('location')).toHaveTextContent('/admin/scores');
    });

    it('goes nowhere from a bare /admin either', async () => {
      renderMenu('/admin');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /admin panel/i }));

      expect(screen.getByTestId('location')).toHaveTextContent('/admin');
    });
  });

  /**
   * This menu sits in the header of every page, the admin console included, so
   * all four of its links and its Logout used to be one tap from losing an
   * unsaved section. Only Admin Panel was handled, and only as a no-op.
   */
  describe('with unsaved work on screen', () => {
    let confirmSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      clearUnsavedWork();
      confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      registerUnsavedWork({ isDirty: () => true, message: 'Unsaved scores' });
    });

    afterEach(() => {
      confirmSpy.mockRestore();
      clearUnsavedWork();
    });

    it('asks before My Team throws it away', async () => {
      renderMenu('/admin/scores');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /join a team/i }));

      expect(confirmSpy).toHaveBeenCalledWith('Unsaved scores');
      expect(screen.getByTestId('location')).toHaveTextContent('/my-team');
    });

    it('stays put when the admin says no', async () => {
      confirmSpy.mockReturnValue(false);
      renderMenu('/admin/scores');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /join a team/i }));

      expect(screen.getByTestId('location')).toHaveTextContent('/admin/scores');
    });

    // Cancelling leaves the menu up rather than closing as though something had
    // happened — Radix skips its own select handling once the click is
    // cancelled, so the second item below is still there to click.
    it('guards Edit Profile and Message Board too, and stays open', async () => {
      confirmSpy.mockReturnValue(false);
      renderMenu('/admin/scores');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /edit profile/i }));
      expect(screen.getByTestId('location')).toHaveTextContent('/admin/scores');

      await userEvent.click(await screen.findByRole('menuitem', { name: /message board/i }));
      expect(screen.getByTestId('location')).toHaveTextContent('/admin/scores');
    });

    // signOut jumps to the home page in-app, so beforeunload never fires.
    it('asks before Logout throws it away, and obeys no', async () => {
      confirmSpy.mockReturnValue(false);
      renderMenu('/admin/scores');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /sign out/i }));

      expect(confirmSpy).toHaveBeenCalledWith('Unsaved scores');
      expect(mockSignOut).not.toHaveBeenCalled();
    });

    it('signs out once the admin says to discard it', async () => {
      renderMenu('/admin/scores');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /sign out/i }));

      expect(mockSignOut).toHaveBeenCalled();
    });

    it('does not ask for Admin Panel, which goes nowhere anyway', async () => {
      mockUseAdminAccess.mockReturnValue({ isAdminAccessGranted: true });
      renderMenu('/admin/scores');
      await openMenu();

      await userEvent.click(await screen.findByRole('menuitem', { name: /admin panel/i }));

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(screen.getByTestId('location')).toHaveTextContent('/admin/scores');
    });
  });
});
