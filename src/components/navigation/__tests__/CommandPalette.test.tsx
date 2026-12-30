import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import CommandPalette from '@/components/navigation/CommandPalette';
import { clearUnsavedWork, registerUnsavedWork } from '@/utils/unsavedChanges';

// Polyfill ResizeObserver for jsdom (cmdk needs it).
globalThis.ResizeObserver =
  globalThis.ResizeObserver ||
  (class {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
  } as unknown as typeof ResizeObserver);

const navigateMock = vi.fn();

vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigateMock };
});

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock('@/contexts/auth-context', () => ({ useAuth: () => auth }));

const teamsMock = vi.fn(() => ({ data: [] as Array<Record<string, unknown>> }));

vi.mock('@/hooks/teams', () => ({
  useTeamsQuery: () => teamsMock(),
}));

const openPalette = async (address = '/') => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[address]}>
      <CommandPalette />
    </MemoryRouter>
  );
  await user.click(screen.getByRole('button'));
  return user;
};

const team = (id: string, name: string, divisionName?: string) => ({
  id,
  name,
  divisionName,
});

beforeEach(() => {
  vi.clearAllMocks();
  auth.user = null;
  teamsMock.mockReturnValue({ data: [] });
});

// jsdom does no styling, so this pins the classes. In the paper top bar, paper.css draws a 1px
// edge and an orange focus outline on buttons; the search button keeps the paper outline
// button's ink edge and ink outline, as it had before that look moved into Button.
describe('CommandPalette search button', () => {
  const navFix = [
    'border-paper-ink!',
    'dark:border-paper-cream!',
    'focus-visible:outline-paper-ink!',
    'dark:focus-visible:outline-paper-cream!',
  ];
  const renderTrigger = () =>
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>
    );

  it('keeps its ink edge and ink focus outline on paper', () => {
    renderTrigger();

    expect(screen.getByRole('button', { name: 'Search' })).toHaveClass(...navFix);
  });
});

describe('CommandPalette', () => {
  it('lists every page it can jump to', async () => {
    await openPalette();

    for (const name of [
      'Go to Home',
      'View Standings',
      'View Schedule',
      'Browse Teams',
      'View Playoffs',
      'Season History',
      'Message Board',
      'Compare Teams',
      'League Insights',
      'Help',
      'Contact',
      'Join the League',
      'Sign in',
    ]) {
      expect(await screen.findByText(name)).toBeInTheDocument();
    }
  });

  it('reaches Compare, which no other menu offered', async () => {
    // X-02: /compare used to be reachable only by typing the URL.
    const user = await openPalette();

    await user.click(await screen.findByText('Compare Teams'));

    expect(navigateMock).toHaveBeenCalledWith('/compare', undefined);
  });

  it('reaches Insights, which was only a button on /stats', async () => {
    const user = await openPalette();

    await user.click(await screen.findByText('League Insights'));

    expect(navigateMock).toHaveBeenCalledWith('/insights', undefined);
  });

  it.each([
    ['help', '/help'],
    ['contact', '/contact'],
    ['join', '/join'],
    ['playoffs', '/playoffs'],
  ])('finds the page for "%s"', async (text, path) => {
    const user = await openPalette();

    await user.type(await screen.findByRole('combobox'), `${text}{Enter}`);

    expect(navigateMock).toHaveBeenCalledWith(path, undefined);
  });

  it('takes a guest to sign in, and back to the same place after it', async () => {
    const user = await openPalette('/schedule?date=2026-10-15#late');

    await user.type(await screen.findByRole('combobox'), 'sign in{Enter}');

    expect(navigateMock).toHaveBeenCalledWith('/auth', {
      state: { returnTo: '/schedule?date=2026-10-15#late' },
    });
  });

  it('offers no sign-in to a member', async () => {
    auth.user = { id: 'u1' };
    const user = await openPalette();
    expect(await screen.findByText('Join the League')).toBeInTheDocument();
    expect(screen.queryByText('Sign in')).not.toBeInTheDocument();

    await user.type(screen.getByRole('combobox'), 'sign in');

    expect(screen.queryByText('Sign in')).not.toBeInTheDocument();
  });

  it('names its trigger even when it is the icon alone', () => {
    // Below xl the button has no visible text. Unnamed, it is the header's
    // axe `button-name` violation from X-01.
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>
    );

    expect(screen.getByRole('button', { name: /search/i })).toBeInTheDocument();
  });

  it('lists teams by name, with their division', async () => {
    teamsMock.mockReturnValue({
      data: [team('t1', 'Bag Ass Bandits', 'Competitive'), team('t2', 'Cuzzo Crew')],
    });
    const user = await openPalette();

    expect(await screen.findByText('Bag Ass Bandits')).toBeInTheDocument();
    expect(screen.getByText('Competitive')).toBeInTheDocument();
    // A team with no division shows its name and nothing beside it.
    expect(screen.getByText('Cuzzo Crew')).toBeInTheDocument();

    await user.click(screen.getByText('Bag Ass Bandits'));

    expect(navigateMock).toHaveBeenCalledWith('/teams/bag-ass-bandits', undefined);
  });

  it('offers the whole teams page once there are more than ten', async () => {
    teamsMock.mockReturnValue({
      data: Array.from({ length: 12 }, (_, i) => team(`t${i}`, `Team ${i}`)),
    });
    const user = await openPalette();

    const viewAll = await screen.findByText('View all 12 teams...');
    expect(viewAll).toBeInTheDocument();
    // Only the first ten are listed individually.
    expect(screen.queryByText('Team 10')).not.toBeInTheDocument();

    await user.click(viewAll);

    expect(navigateMock).toHaveBeenCalledWith('/teams', undefined);
  });

  it('gives the focus back on Escape: to its button, or to where the reader was', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
        <button type="button">Elsewhere</button>
      </MemoryRouter>
    );
    const search = screen.getByRole('button', { name: 'Search' });
    const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });

    await user.click(search);
    expect(await screen.findByRole('combobox')).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(search).toHaveFocus());

    elsewhere.focus();
    await user.keyboard('{Meta>}k{/Meta}');
    expect(await screen.findByRole('combobox')).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(elsewhere).toHaveFocus());
  });

  it('opens on Cmd+K', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>
    );

    expect(screen.queryByText('Go to Home')).not.toBeInTheDocument();

    await user.keyboard('{Meta>}k{/Meta}');

    expect(await screen.findByText('Go to Home')).toBeInTheDocument();
  });
});

/**
 * The palette is in the header of every page, the admin console included, and
 * every entry in it is a jump to another page. Nothing asked first.
 */
describe('CommandPalette with unsaved work on screen', () => {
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

  it('asks before a jump throws it away', async () => {
    const user = await openPalette();

    await user.click(await screen.findByText('View Standings'));

    expect(confirmSpy).toHaveBeenCalledWith('Unsaved scores');
    expect(navigateMock).toHaveBeenCalledWith('/stats', undefined);
  });

  // Asked before the palette closes, not after: a refused jump should leave it
  // exactly as it was, not shut as though something had happened.
  it('goes nowhere and stays open when the admin says no', async () => {
    confirmSpy.mockReturnValue(false);
    const user = await openPalette();

    await user.click(await screen.findByText('View Standings'));

    expect(navigateMock).not.toHaveBeenCalled();
    expect(screen.getByText('View Standings')).toBeInTheDocument();
  });

  it('never asks while there is nothing to lose', async () => {
    clearUnsavedWork();
    const user = await openPalette();

    await user.click(await screen.findByText('View Standings'));

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith('/stats', undefined);
  });
});
