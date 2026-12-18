import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import BlindDrawSignupForm from '../BlindDrawSignupForm';

const mockMutateAsync = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useBlindDrawSettings', () => ({
  useBlindDrawSettings: () => ({ data: undefined }),
}));
vi.mock('@/hooks/useBlindDrawSignups', () => ({
  useAddBlindDrawSignup: () => ({ mutateAsync: mockMutateAsync, isPending: false }),
}));
vi.mock('@/hooks/useToast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const signUp = async () => {
  const user = userEvent.setup();
  render(<BlindDrawSignupForm eventDate="2026-10-08" />);
  await user.type(screen.getByRole('textbox', { name: 'First name' }), 'Sam');
  await user.type(screen.getByRole('textbox', { name: 'Last initial' }), 'k');
  await user.click(screen.getByRole('button', { name: /sign up/i }));
};

describe('BlindDrawSignupForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prints the sign-up order as a ticket number on the paper look', async () => {
    mockMutateAsync.mockResolvedValue(14);
    await signUp();

    expect(await screen.findByText('014')).toBeInTheDocument();
    expect(screen.getByText('Ticket No.')).toBeInTheDocument();
  });

  it('shows no ticket number when the sign-up order is unknown', async () => {
    mockMutateAsync.mockResolvedValue(null);
    await signUp();

    expect(await screen.findByText("You're in. See you Thursday.")).toBeInTheDocument();
    expect(screen.queryByText('Ticket No.')).not.toBeInTheDocument();
  });

  it('names both fields, since a placeholder is not a name', () => {
    render(<BlindDrawSignupForm eventDate="2026-10-08" />);

    expect(screen.getByRole('textbox', { name: 'First name' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Last initial' })).toBeInTheDocument();
  });

  // "L.I." was only a placeholder: it vanished on typing and did not say what
  // it meant. Each field now has a small visible label above it.
  it('shows a visible label above each field, not just a placeholder', () => {
    render(<BlindDrawSignupForm eventDate="2026-10-08" />);

    const initial = screen.getByLabelText('Last initial');
    expect(screen.getByText('Last initial').tagName).toBe('LABEL');
    expect(screen.getByText('First name').tagName).toBe('LABEL');
    expect(initial).not.toHaveAttribute('placeholder');
    expect(screen.queryByPlaceholderText('L.I.')).not.toBeInTheDocument();
    expect(screen.getByText('Last initial')).toHaveClass('whitespace-nowrap');
  });

  it('ties each error to its field for screen readers', async () => {
    const user = userEvent.setup();
    render(<BlindDrawSignupForm eventDate="2026-10-08" />);

    await user.click(screen.getByRole('button', { name: /sign up/i }));

    const first = screen.getByRole('textbox', { name: 'First name' });
    const initial = screen.getByRole('textbox', { name: 'Last initial' });
    expect(first).toHaveAttribute('aria-invalid', 'true');
    expect(first).toHaveAccessibleDescription('Name required');
    expect(initial).toHaveAttribute('aria-invalid', 'true');
    expect(initial).toHaveAccessibleDescription('Letter only');
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  // Pale red on the orange card was hard to read; paper prints the errors in
  // cream.
  it('prints the errors in cream', async () => {
    const user = userEvent.setup();
    render(<BlindDrawSignupForm eventDate="2026-10-08" />);

    await user.click(screen.getByRole('button', { name: /sign up/i }));

    for (const message of ['Name required', 'Letter only']) {
      expect(screen.getByText(message)).toHaveClass('text-paper-cream');
      expect(screen.getByText(message)).not.toHaveClass('text-red-300');
    }
  });

  it('replaces the form with the confirmation once the sign-up is saved', async () => {
    mockMutateAsync.mockResolvedValue({ id: 'signup-1' });
    const user = userEvent.setup();
    render(<BlindDrawSignupForm eventDate="2026-10-08" />);

    await user.type(screen.getByRole('textbox', { name: 'First name' }), 'Sam');
    await user.type(screen.getByRole('textbox', { name: 'Last initial' }), 'k');
    await user.click(screen.getByRole('button', { name: /sign up/i }));

    expect(mockMutateAsync).toHaveBeenCalledWith({
      eventDate: '2026-10-08',
      firstName: 'Sam',
      lastInitial: 'K',
    });
    expect(await screen.findByText("You're in. See you Thursday.")).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'First name' })).not.toBeInTheDocument();
  });

  it('adds no aria-invalid while the fields are fine', () => {
    render(<BlindDrawSignupForm eventDate="2026-10-08" />);

    expect(screen.getByRole('textbox', { name: 'First name' })).not.toHaveAttribute('aria-invalid');
  });
});
