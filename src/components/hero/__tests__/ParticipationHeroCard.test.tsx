import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockUseConfirmationSeason = vi.hoisted(() => vi.fn());
const mockUseTeamMembership = vi.hoisted(() => vi.fn());
const mockUseTeamParticipation = vi.hoisted(() => vi.fn());
const submit = vi.hoisted(() => ({ mutateAsync: vi.fn(), isPending: false }));

vi.mock('@/hooks/useSeasonParticipation', () => ({
  useConfirmationSeason: () => mockUseConfirmationSeason(),
  useTeamParticipation: (...args: unknown[]) => mockUseTeamParticipation(...args),
  useSubmitParticipation: () => submit,
}));

vi.mock('@/hooks/useTeamMembership', () => ({
  useTeamMembership: () => mockUseTeamMembership(),
}));

const theme = vi.hoisted(() => ({ shouldApplyWinter: false }));

vi.mock('@/hooks/useSeasonalTheme', () => ({
  useSeasonalTheme: () => ({
    shouldApplyWinter: theme.shouldApplyWinter,
    isWinterTheme: theme.shouldApplyWinter,
  }),
  useSeasonalThemeBase: () => ({ isWinterTheme: theme.shouldApplyWinter }),
}));

vi.mock('../HeroCardBase', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import ParticipationHeroCard from '../ParticipationHeroCard';

const season = { id: 's-1', name: 'Fall 2026' };
const ownTeam = { id: 't-1', name: 'Wolves' };

const membership = (overrides: Record<string, unknown> = {}) => ({
  membership: { id: 'm-1', team_id: 't-1', is_approved: true, team: ownTeam, ...overrides },
  isFetching: false,
});

describe('ParticipationHeroCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseConfirmationSeason.mockReturnValue({ data: season, isLoading: false });
    mockUseTeamParticipation.mockReturnValue({ data: null, isLoading: false });
    submit.mutateAsync.mockImplementation(() => Promise.resolve());
    submit.isPending = false;
    theme.shouldApplyWinter = false;
  });

  // Quiet paper prints the title in the poster font, with the gaps between
  // words opened up; winter keeps Bebas.
  it.each([
    [false, ['font-archivo', 'font-black', '[word-spacing:0.08em]'], 'font-bebas'],
    [true, ['font-bebas', 'tracking-wide'], 'font-archivo'],
  ])('prints the title for the theme (winter %s)', (winter, fonts, notFont) => {
    theme.shouldApplyWinter = winter;
    mockUseTeamMembership.mockReturnValue(membership());
    render(<ParticipationHeroCard />);

    const title = screen.getByRole('heading', { name: 'Confirm your team for Fall 2026' });
    expect(title).toHaveClass(...fonts);
    expect(title).not.toHaveClass(notFont);
  });

  it('answers for the signed-in member’s own team, with nothing to choose', () => {
    mockUseTeamMembership.mockReturnValue(membership());

    render(<ParticipationHeroCard />);

    expect(screen.getByText('Confirm your team for Fall 2026')).toBeInTheDocument();
    expect(screen.getByText('Wolves')).toBeInTheDocument();
    // The team picker is gone: a person can only answer for their own team.
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(mockUseTeamParticipation).toHaveBeenCalledWith('s-1', 't-1');
  });

  it('draws nothing for a signed-out visitor', () => {
    mockUseTeamMembership.mockReturnValue({ membership: null, isFetching: false });

    const { container } = render(<ParticipationHeroCard />);

    expect(container).toBeEmptyDOMElement();
  });

  it('draws nothing for a member whose request is not approved yet', () => {
    mockUseTeamMembership.mockReturnValue(membership({ is_approved: false }));

    const { container } = render(<ParticipationHeroCard />);

    expect(container).toBeEmptyDOMElement();
  });

  it('draws nothing while the membership is still loading', () => {
    mockUseTeamMembership.mockReturnValue({ membership: null, isFetching: true });

    const { container } = render(<ParticipationHeroCard />);

    expect(container).toBeEmptyDOMElement();
  });

  it('draws nothing when no season is open for confirmation', () => {
    mockUseConfirmationSeason.mockReturnValue({ data: null, isLoading: false });
    mockUseTeamMembership.mockReturnValue(membership());

    const { container } = render(<ParticipationHeroCard />);

    expect(container).toBeEmptyDOMElement();
  });

  it('cannot be sent until the captain picks an answer', () => {
    mockUseTeamMembership.mockReturnValue(membership());

    render(<ParticipationHeroCard />);

    expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled();
  });

  // Paper: the orange Submit faded to half on the navy card (about 2.2:1).
  // Disabled, it is an open cream outline instead. Winter keeps its button.
  const paperDisabled = [
    'disabled:bg-transparent',
    'disabled:text-paper-cream',
    'disabled:border-paper-cream',
    'disabled:shadow-none',
    'dark:disabled:shadow-none',
  ];

  it('draws a disabled paper Submit as a cream outline', () => {
    mockUseTeamMembership.mockReturnValue(membership());
    render(<ParticipationHeroCard />);

    const button = screen.getByRole('button', { name: 'Submit' });
    expect(button).toBeDisabled();
    expect(button).toHaveClass(...paperDisabled, 'bg-paper-orange');
  });

  it('keeps the winter Submit as it was', () => {
    theme.shouldApplyWinter = true;
    mockUseTeamMembership.mockReturnValue(membership());
    render(<ParticipationHeroCard />);

    const button = screen.getByRole('button', { name: 'Submit' });
    expect(button).toHaveClass('w-full', 'bg-white/20', 'hover:bg-white/30', 'border-white/20');
    for (const cls of paperDisabled) expect(button).not.toHaveClass(cls);
  });

  it('sends "Playing" for the own team, then closes the form', async () => {
    const user = userEvent.setup();
    mockUseTeamMembership.mockReturnValue(membership());
    render(<ParticipationHeroCard />);

    await user.click(screen.getByRole('radio', { name: 'Playing' }));

    // The chosen answer lights up green; the other one stays plain.
    expect(screen.getByText('Playing').closest('label')).toHaveClass('bg-green-500/30');
    expect(screen.getByText('Not Playing').closest('label')).not.toHaveClass('bg-red-500/30');

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(submit.mutateAsync).toHaveBeenCalledWith({
      seasonId: 's-1',
      teamId: 't-1',
      status: 'PLAYING',
      submittedByName: 'Wolves',
    });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument()
    );
  });

  it('sends "Not Playing" and marks it in red', async () => {
    const user = userEvent.setup();
    mockUseTeamMembership.mockReturnValue(membership());
    render(<ParticipationHeroCard />);

    await user.click(screen.getByRole('radio', { name: 'Not Playing' }));

    expect(screen.getByText('Not Playing').closest('label')).toHaveClass('bg-red-500/30');
    expect(screen.getByText('Playing').closest('label')).not.toHaveClass('bg-green-500/30');

    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(submit.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'NOT_PLAYING' })
    );
  });

  it('cannot be sent twice while the answer is saving', () => {
    submit.isPending = true;
    mockUseTeamMembership.mockReturnValue(membership());

    render(<ParticipationHeroCard />);

    const button = screen.getByRole('button', { name: 'Submit' });
    expect(button).toBeDisabled();
    expect(button.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it.each([
    ['PLAYING', 'Playing', 'bg-green-500/20'],
    ['NOT_PLAYING', 'Not Playing', 'bg-red-500/20'],
  ])('shows a saved %s answer instead of the form', (status, label, tint) => {
    mockUseTeamMembership.mockReturnValue(membership());
    mockUseTeamParticipation.mockReturnValue({
      data: { status, updated_at: '2026-09-01T18:30:00' },
      isLoading: false,
    });

    render(<ParticipationHeroCard />);

    const saved = screen.getByText(/^Saved /);
    expect(saved.parentElement).toHaveClass(tint);
    expect(saved.parentElement).toHaveTextContent(label);
    expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
  });

  it('lets the captain change a saved answer, starting from the saved one', async () => {
    const user = userEvent.setup();
    mockUseTeamMembership.mockReturnValue(membership());
    mockUseTeamParticipation.mockReturnValue({
      data: { status: 'NOT_PLAYING', updated_at: '2026-09-01T18:30:00' },
      isLoading: false,
    });
    render(<ParticipationHeroCard />);

    await user.click(screen.getByRole('button', { name: 'Change response' }));

    expect(screen.getByRole('radio', { name: 'Not Playing' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Change response' })).not.toBeInTheDocument();
  });

  it('shows a spinner while the saved answer loads', () => {
    mockUseTeamMembership.mockReturnValue(membership());
    mockUseTeamParticipation.mockReturnValue({ data: undefined, isLoading: true });

    const { container } = render(<ParticipationHeroCard />);

    // The form's own Submit button has no spinner, so this one is the loader.
    expect(container.querySelectorAll('.animate-spin')).toHaveLength(1);
  });
});
