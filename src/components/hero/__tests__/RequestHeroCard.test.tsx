import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { HeroCard } from '@/types/heroCard';

import RequestHeroCard from '../RequestHeroCard';

const mutateAsync = vi.fn(() => Promise.resolve());
const submit = vi.hoisted(() => ({ isPending: false }));
const history = vi.hoisted(() => ({ data: [] as unknown[] | undefined, isLoading: false }));

vi.mock('@/hooks/teams', () => ({
  useTeamsArray: () => ({
    teams: [{ id: 'team-1', name: '3 Amigos' }],
    isLoading: false,
  }),
}));

vi.mock('@/hooks/useTeamRequests', () => ({
  useSubmitRequest: () => ({ mutateAsync, isPending: submit.isPending }),
  useTeamRequests: () => history,
}));

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  m: {
    div: ({ children }: React.HTMLAttributes<HTMLDivElement>) => <div>{children}</div>,
  },
}));

const theme = vi.hoisted(() => ({ shouldApplyWinter: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({ shouldApplyWinter: theme.shouldApplyWinter }),
  useSeasonalThemeBase: () => ({ isWinterTheme: theme.shouldApplyWinter }),
}));

vi.mock('../HeroCardBase', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const card = { id: 'card-1', type: 'request', title: 'Requests' } as unknown as HeroCard;

/** Pick the team, which is what reveals the request types. */
const pickTeam = async (user: ReturnType<typeof userEvent.setup>) => {
  // The team picker is a combobox button showing its own placeholder text.
  await user.click(screen.getByText('Choose a team...'));
  await user.click(await screen.findByRole('option', { name: '3 Amigos' }));
};

/** Pick the team and the request type, which is what reveals the fields. */
const openTimeChange = async (user: ReturnType<typeof userEvent.setup>) => {
  render(<RequestHeroCard card={card} />);

  await pickTeam(user);
  await user.click(screen.getByRole('button', { name: /time change/i }));
};

describe('RequestHeroCard', () => {
  beforeAll(() => {
    // The team picker is built on cmdk, which observes its own size, and Radix
    // Select captures the pointer. jsdom has neither.
    function ResizeObserverCtor(this: {
      observe: () => undefined;
      unobserve: () => undefined;
      disconnect: () => undefined;
    }) {
      this.observe = () => undefined;
      this.unobserve = () => undefined;
      this.disconnect = () => undefined;
    }
    globalThis.ResizeObserver = ResizeObserverCtor as unknown as typeof ResizeObserver;
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn().mockReturnValue(false);
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    theme.shouldApplyWinter = false;
    submit.isPending = false;
    history.data = [];
    history.isLoading = false;
  });

  // Quiet paper prints the title in the poster font, with the gaps between
  // words opened up; winter keeps Bebas.
  it.each([
    [false, ['font-archivo', 'font-black', '[word-spacing:0.08em]'], 'font-bebas'],
    [true, ['font-bebas', 'tracking-wide'], 'font-archivo'],
  ])('prints the title for the theme (winter %s)', (winter, fonts, notFont) => {
    theme.shouldApplyWinter = winter;
    render(<RequestHeroCard card={card} />);

    const title = screen.getByRole('heading', { name: 'Requests' });
    expect(title).toHaveClass(...fonts);
    expect(title).not.toHaveClass(notFont);
  });

  // A typed time could be anything — "7ish", "as early as possible" — and the
  // admin approving it then has nothing exact to act on.
  it("offers the league's real blocks instead of a text box", async () => {
    const user = userEvent.setup();
    await openTimeChange(user);

    expect(screen.queryByPlaceholderText('e.g., 7:00 PM')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('Requested timeslot'));

    expect(await screen.findByRole('option', { name: '7:00 + 7:30 PM' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '5:00 + 5:30 PM' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '9:00 + 9:30 PM' })).toBeInTheDocument();
  });

  // 9:30 PM is a real stored time that starts no block, so it can never be
  // booked as one and is not offered on its own.
  it('does not offer a time that starts no block', async () => {
    const user = userEvent.setup();
    await openTimeChange(user);

    await user.click(screen.getByLabelText('Requested timeslot'));

    expect(screen.queryByRole('option', { name: '9:30 PM' })).not.toBeInTheDocument();
  });

  it("stores the block's first time, which is what a booking takes", async () => {
    const user = userEvent.setup();
    await openTimeChange(user);

    await user.click(screen.getByLabelText('Requested timeslot'));
    await user.click(await screen.findByRole('option', { name: '7:00 + 7:30 PM' }));
    await user.click(screen.getByRole('button', { name: /submit request/i }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          request_type: 'TIME_CHANGE',
          requested_timeslot: '7:00 PM',
        })
      )
    );
  });

  it('cannot send a time change that names no time', async () => {
    const user = userEvent.setup();
    await openTimeChange(user);

    expect(screen.getByRole('button', { name: /submit request/i })).toBeDisabled();
  });

  it('says that one time books two', async () => {
    const user = userEvent.setup();
    await openTimeChange(user);

    expect(screen.getByText(/block of two back-to-back slots/i)).toBeInTheDocument();
  });

  it('falls back to a plain title and prints the subtitle', () => {
    const untitled = { ...card, title: '', subtitle: 'Ask before Thursday' } as HeroCard;
    render(<RequestHeroCard card={untitled} />);

    expect(screen.getByRole('heading', { name: 'Submit a Request' })).toBeInTheDocument();
    expect(screen.getByText('Ask before Thursday')).toBeInTheDocument();
  });

  it('sends a bye with its date and reason, then clears the form', async () => {
    const user = userEvent.setup();
    render(<RequestHeroCard card={card} />);
    await pickTeam(user);
    await user.click(screen.getByRole('button', { name: /bye request/i }));

    expect(screen.getByText('Date to skip')).toBeInTheDocument();
    // The date field has no label link, so find it by its type.
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-12-17' } });
    await user.type(screen.getByPlaceholderText('Explain your request...'), 'Holiday party');
    await user.click(screen.getByRole('button', { name: /submit request/i }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        team_id: 'team-1',
        request_type: 'BYE_REQUEST',
        match_date: '2026-12-17',
        current_timeslot: undefined,
        requested_timeslot: undefined,
        reason: 'Holiday party',
        submitted_by_name: '3 Amigos',
      })
    );
    // The form closes; the type picker stays for the next request.
    await waitFor(() => expect(screen.queryByText('Date to skip')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /bye request/i })).toBeInTheDocument();
  });

  it('cannot be sent twice while a request is saving', async () => {
    submit.isPending = true;
    const user = userEvent.setup();
    render(<RequestHeroCard card={card} />);
    await pickTeam(user);
    await user.click(screen.getByRole('button', { name: /bye request/i }));

    const button = screen.getByRole('button', { name: /submit request/i });
    expect(button).toBeDisabled();
    expect(button.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it("opens the team's past requests and goes back to the form", async () => {
    history.data = [
      {
        id: 'r-1',
        request_type: 'BYE_REQUEST',
        status: 'APPROVED',
        match_date: '2026-11-05',
        created_at: '2026-11-01T12:00:00Z',
      },
    ];
    const user = userEvent.setup();
    render(<RequestHeroCard card={card} />);

    // No team, no history: the button waits for a team to be picked.
    expect(screen.queryByRole('button', { name: /history/i })).not.toBeInTheDocument();
    await pickTeam(user);
    await user.click(screen.getByRole('button', { name: /history/i }));

    expect(screen.getByText('Recent Requests')).toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();
    // The history takes the place of the request types.
    expect(screen.queryByRole('button', { name: /bye request/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to form' }));

    expect(screen.queryByText('Recent Requests')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /bye request/i })).toBeInTheDocument();
  });

  it('shows no history button while the past requests have not arrived', async () => {
    history.data = undefined;
    const user = userEvent.setup();
    render(<RequestHeroCard card={card} />);
    await pickTeam(user);

    expect(screen.getByRole('button', { name: /bye request/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /history/i })).not.toBeInTheDocument();
  });
});
